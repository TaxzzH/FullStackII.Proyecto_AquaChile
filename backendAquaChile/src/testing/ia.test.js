import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import test from 'node:test';
import { DATOS_EXCLUIDOS, construirDatosParaIA, eliminarDatosPersonales } from '../services/datosParaIA.js';
import {
  ErrorIA,
  INSTRUCCIONES_IA,
  generarGuiaEntrevista,
  obtenerModelo,
  obtenerModeloRespaldo,
} from '../services/gemini.js';

process.env.JWT_SECRET = 'secreto-prueba-ia';

// ---------- Filtro de datos personales ----------
test('elimina correos, RUT y teléfonos de los antecedentes', () => {
  const { texto, eliminados } = eliminarDatosPersonales(
    'Contacto: ana.perez@correo.cl, RUT 12.345.678-5, fono +56 9 1234 5678. Experiencia en planta.'
  );
  assert.doesNotMatch(texto, /ana\.perez|12\.345|1234 5678/);
  assert.match(texto, /\[correo eliminado\].*\[RUT eliminado\].*\[teléfono eliminado\]/);
  assert.match(texto, /Experiencia en planta/);
  assert.deepEqual(eliminados, ['correo', 'rut', 'telefono']);
});

test('construye los datos solo con información del cargo', () => {
  const solicitud = {
    id: 3,
    cargo: 'Operario',
    cargoOferta: 'Analista de Calidad',
    familiaCargo: 'Calidad',
    descripcion: 'Control de calidad. Consultas a rrhh@aquachile.cl',
    funciones: 'Registrar indicadores',
    requisitos: '',
    evaluador: 'Juan Pérez',
    nombreCandidato: 'Valentina Rojas',
    correo: 'valentina@ejemplo.com',
    observaciones: 'Muy buena entrevista',
  };
  const { datosEnviados, datosEliminados } = construirDatosParaIA(solicitud, '  3 años en planta  ');

  assert.deepEqual(datosEnviados, {
    cargo: 'Analista de Calidad',
    familiaCargo: 'Calidad',
    descripcion: 'Control de calidad. Consultas a [correo eliminado]',
    funciones: 'Registrar indicadores',
    antecedentesAnonimizados: '3 años en planta',
  });
  assert.deepEqual(datosEliminados, []);
  const enviado = JSON.stringify(datosEnviados);
  for (const dato of ['Valentina', 'valentina@ejemplo.com', 'Juan Pérez', 'Muy buena entrevista']) {
    assert.ok(!enviado.includes(dato), `No debe enviarse: ${dato}`);
  }
  assert.ok(DATOS_EXCLUIDOS.includes('Archivo CV'));
});

test('usa el cargo de la solicitud si no hay oferta y rechaza antecedentes muy largos', () => {
  const sinOferta = construirDatosParaIA({ cargo: 'Jefe de Turno', familiaCargo: 'Operaciones' });
  assert.deepEqual(sinOferta.datosEnviados, { cargo: 'Jefe de Turno', familiaCargo: 'Operaciones' });

  const largo = construirDatosParaIA({ cargo: 'X', familiaCargo: 'Y' }, 'a'.repeat(1501));
  assert.match(largo.error, /1500 caracteres/);
});

// ---------- Cliente de Gemini (API simulada) ----------
const guiaValida = {
  resumenCargo: 'Cargo de control de calidad.',
  criterios: [{ nombre: 'Rigurosidad', motivo: 'Registrar indicadores' }],
  preguntas: [{ pregunta: '¿Cómo verificas un registro?', criterio: 'Rigurosidad', queObservar: 'Pasos concretos' }],
  alertas: ['Faltan detalles del turno'],
};

const respuestaGemini = (cuerpo, status = 200) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => cuerpo,
});

const conClave = async (fn) => {
  const anterior = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'clave-de-prueba';
  try {
    return await fn();
  } finally {
    if (anterior === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = anterior;
  }
};

test('envía a Gemini la clave, las instrucciones y pide salida JSON', () =>
  conClave(async () => {
    let peticion;
    const fetchImpl = async (url, opciones) => {
      peticion = { url, opciones, cuerpo: JSON.parse(opciones.body) };
      return respuestaGemini({
        candidates: [{ content: { parts: [{ text: 'pensando...', thought: true }, { text: JSON.stringify(guiaValida) }] } }],
      })();
    };

    const guia = await generarGuiaEntrevista({ cargo: 'Analista de Calidad' }, { fetchImpl });

    assert.deepEqual(guia, { modelo: obtenerModelo(), ...guiaValida });
    assert.match(peticion.url, new RegExp(`/models/${obtenerModelo()}:generateContent$`));
    assert.equal(peticion.opciones.headers['x-goog-api-key'], 'clave-de-prueba');
    assert.equal(peticion.cuerpo.generationConfig.responseMimeType, 'application/json');
    assert.equal(peticion.cuerpo.generationConfig.thinkingConfig.thinkingLevel, 'low');
    assert.equal(peticion.cuerpo.systemInstruction.parts[0].text, INSTRUCCIONES_IA.join('\n'));
    assert.match(peticion.cuerpo.contents[0].parts[0].text, /Analista de Calidad/);
  }));

test('sin GEMINI_API_KEY responde 503 sin llamar a Gemini', async () => {
  const anterior = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(
      generarGuiaEntrevista({}, { fetchImpl: () => assert.fail('no debe llamar a la API') }),
      (error) => error instanceof ErrorIA && error.status === 503
    );
  } finally {
    if (anterior !== undefined) process.env.GEMINI_API_KEY = anterior;
  }
});

test('traduce los errores de Gemini a mensajes claros', () =>
  conClave(async () => {
    const casos = [
      [respuestaGemini({ error: { message: 'quota' } }, 429), 429, /límite de uso/],
      [respuestaGemini({ error: { message: 'bad key' } }, 400), 502, /no pudo generar/],
      [respuestaGemini({ candidates: [{ content: { parts: [{ text: 'no es json' }] } }] }), 502, /incompleta/],
      [respuestaGemini({ candidates: [{ content: { parts: [{ text: '{"preguntas":[]}' }] } }] }), 502, /incompleta/],
      [async () => { throw new TypeError('fetch failed'); }, 502, /alta demanda o no responde/],
      [respuestaGemini({ error: { message: 'high demand' } }, 503), 502, /alta demanda o no responde/],
    ];
    const errorOriginal = console.error;
    console.error = () => {};
    try {
      for (const [fetchImpl, status, mensaje] of casos) {
        await assert.rejects(
          generarGuiaEntrevista({}, { fetchImpl }),
          (error) => error instanceof ErrorIA && error.status === status && mensaje.test(error.message)
        );
      }
    } finally {
      console.error = errorOriginal;
    }
  }));

test('completa campos opcionales que falten en la respuesta', () =>
  conClave(async () => {
    const fetchImpl = respuestaGemini({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ preguntas: guiaValida.preguntas }) }] } }],
    });
    const guia = await generarGuiaEntrevista({}, { fetchImpl });
    assert.deepEqual(guia, {
      modelo: obtenerModelo(),
      resumenCargo: '',
      criterios: [],
      preguntas: guiaValida.preguntas,
      alertas: [],
    });
  }));

test('si el modelo principal está saturado, responde el modelo de respaldo', () =>
  conClave(async () => {
    const llamados = [];
    const fetchImpl = async (url) => {
      llamados.push(url);
      return url.includes(`/${obtenerModelo()}:`)
        ? respuestaGemini({ error: { message: 'high demand' } }, 503)()
        : respuestaGemini({ candidates: [{ content: { parts: [{ text: JSON.stringify(guiaValida) }] } }] })();
    };
    const errorOriginal = console.error;
    console.error = () => {};
    try {
      const guia = await generarGuiaEntrevista({}, { fetchImpl });
      assert.equal(guia.modelo, obtenerModeloRespaldo());
      assert.equal(llamados.length, 2);
    } finally {
      console.error = errorOriginal;
    }
  }));

// ---------- Permisos de la ruta (se cortan antes de consultar la base de datos) ----------
test('la ruta del asistente exige JWT y permite Jefatura, Analista y Evaluador', async () => {
  const { default: apiRouter } = await import('../routes/api.js');
  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);
  const servidor = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => servidor.once('listening', resolve));
  const url = `http://127.0.0.1:${servidor.address().port}/api/solicitudes/1/ia/entrevista`;

  try {
    assert.equal((await fetch(url, { method: 'POST' })).status, 401);

    const { default: apiRouter } = await import('../routes/api.js');
    const capa = apiRouter.stack.find((elemento) =>
      elemento.route?.path === '/solicitudes/:id/ia/entrevista' && elemento.route.methods.post
    );
    const permisos = capa.route.stack.find((middleware) => middleware.handle.rolesPermitidos)?.handle.rolesPermitidos;
    assert.deepEqual(permisos, ['Jefatura', 'Analista', 'Evaluador']);
  } finally {
    await new Promise((resolve) => servidor.close(resolve));
  }
});
