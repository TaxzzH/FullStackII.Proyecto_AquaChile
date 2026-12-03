// Cliente de Google Gemini (API REST generateContent), sin paquetes extra: usa fetch nativo de Node.
// La clave vive solo en el .env del backend; el navegador nunca la ve.

const URL_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODELO_POR_DEFECTO = 'gemini-3.5-flash';
const RESPALDO_POR_DEFECTO = 'gemini-3.5-flash-lite';
// Por intento: si el principal no responde a tiempo, queda margen para el respaldo
const TIEMPO_MAXIMO_MS = 25000;

export const obtenerModelo = () => process.env.GEMINI_MODEL || MODELO_POR_DEFECTO;
// Si el modelo principal está saturado (503) o no responde a tiempo, se intenta una vez con este
export const obtenerModeloRespaldo = () => process.env.GEMINI_MODEL_RESPALDO || RESPALDO_POR_DEFECTO;

// Reglas que sigue el modelo. Se muestran también en pantalla como "criterios usados".
export const INSTRUCCIONES_IA = [
  'Eres un asistente de apoyo para analistas de reclutamiento de una empresa acuícola chilena.',
  'Tu tarea es proponer una guía de entrevista basada SOLO en los requisitos y funciones del cargo entregados.',
  'No decides contrataciones ni descartes: no entregues puntajes, rankings, aprobaciones ni recomendaciones de contratar o rechazar.',
  'No hagas suposiciones sobre la persona ni consideres edad, género, origen, religión, salud, estado civil u otros datos protegidos.',
  'Si la información del cargo es escasa, dilo en las alertas en lugar de inventar requisitos.',
  'Responde en español de Chile, con lenguaje profesional y preguntas abiertas basadas en conductas observables.',
];

// Estructura de respuesta exigida a Gemini (salida JSON estructurada)
const ESQUEMA_RESPUESTA = {
  type: 'OBJECT',
  properties: {
    resumenCargo: { type: 'STRING', description: 'Resumen de 2 o 3 frases de lo que exige el cargo' },
    criterios: {
      type: 'ARRAY',
      description: 'Entre 3 y 5 competencias o requisitos a explorar en la entrevista',
      items: {
        type: 'OBJECT',
        properties: {
          nombre: { type: 'STRING' },
          motivo: { type: 'STRING', description: 'Qué parte de la oferta justifica este criterio' },
        },
        required: ['nombre', 'motivo'],
      },
    },
    preguntas: {
      type: 'ARRAY',
      description: 'Entre 5 y 8 preguntas de entrevista',
      items: {
        type: 'OBJECT',
        properties: {
          pregunta: { type: 'STRING' },
          criterio: { type: 'STRING', description: 'Nombre del criterio que evalúa' },
          queObservar: { type: 'STRING', description: 'Qué evidencia buscar en la respuesta' },
        },
        required: ['pregunta', 'criterio', 'queObservar'],
      },
    },
    alertas: {
      type: 'ARRAY',
      description: 'Limitaciones de estas sugerencias o vacíos de información',
      items: { type: 'STRING' },
    },
  },
  required: ['resumenCargo', 'criterios', 'preguntas', 'alertas'],
};

export class ErrorIA extends Error {
  constructor(mensaje, status) {
    super(mensaje);
    this.status = status;
  }
}

const construirPrompt = (datos) =>
  [
    'Genera una guía de entrevista para el siguiente cargo.',
    'Datos del cargo (JSON):',
    JSON.stringify(datos, null, 2),
  ].join('\n');

// Gemini puede devolver partes de razonamiento interno; solo se usa el texto final
const extraerTexto = (respuesta) =>
  (respuesta?.candidates?.[0]?.content?.parts ?? [])
    .filter((parte) => !parte.thought && typeof parte.text === 'string')
    .map((parte) => parte.text)
    .join('');

// Error transitorio de Gemini: conviene reintentar con el modelo de respaldo
class ErrorTransitorio extends Error {}

const llamarModelo = async (modelo, datos, clave, fetchImpl) => {
  let respuesta;
  try {
    respuesta = await fetchImpl(`${URL_BASE}/${encodeURIComponent(modelo)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: INSTRUCCIONES_IA.join('\n') }] },
        contents: [{ role: 'user', parts: [{ text: construirPrompt(datos) }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: ESQUEMA_RESPUESTA,
          temperature: 0.4,
          // La tarea no necesita razonamiento profundo; así responde más rápido
          thinkingConfig: { thinkingLevel: 'low' },
        },
      }),
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
  } catch {
    throw new ErrorTransitorio(`Sin respuesta de ${modelo}`);
  }

  const cuerpo = await respuesta.json().catch(() => null);
  if (respuesta.ok) return cuerpo;
  if (respuesta.status === 429) {
    throw new ErrorIA('Se alcanzó el límite de uso gratuito de la IA. Espera un minuto e intenta otra vez.', 429);
  }
  console.error(`Error de Gemini (${modelo}):`, respuesta.status, cuerpo?.error?.message);
  if (respuesta.status >= 500) throw new ErrorTransitorio(`${modelo} respondió ${respuesta.status}`);
  throw new ErrorIA('El servicio de IA no pudo generar la respuesta.', 502);
};

/**
 * Pide a Gemini la guía de entrevista. `fetchImpl` permite simular la API en las pruebas.
 * Retorna la guía y el modelo que respondió.
 */
export const generarGuiaEntrevista = async (datos, { fetchImpl = fetch } = {}) => {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave) {
    throw new ErrorIA('El asistente de IA no está configurado: falta GEMINI_API_KEY en el .env del backend.', 503);
  }

  const modelos = [...new Set([obtenerModelo(), obtenerModeloRespaldo()])];
  let cuerpo;
  let modelo;
  for (const candidato of modelos) {
    try {
      cuerpo = await llamarModelo(candidato, datos, clave, fetchImpl);
      modelo = candidato;
      break;
    } catch (error) {
      if (!(error instanceof ErrorTransitorio)) throw error;
    }
  }
  if (!cuerpo) {
    throw new ErrorIA('El servicio de IA está con alta demanda o no responde. Intenta nuevamente en unos minutos.', 502);
  }

  try {
    const guia = JSON.parse(extraerTexto(cuerpo));
    if (!Array.isArray(guia.preguntas) || guia.preguntas.length === 0) throw new Error('Sin preguntas');
    return {
      modelo,
      resumenCargo: String(guia.resumenCargo ?? ''),
      criterios: Array.isArray(guia.criterios) ? guia.criterios : [],
      preguntas: guia.preguntas,
      alertas: Array.isArray(guia.alertas) ? guia.alertas : [],
    };
  } catch {
    throw new ErrorIA('La IA entregó una respuesta incompleta. Intenta generarla otra vez.', 502);
  }
};
