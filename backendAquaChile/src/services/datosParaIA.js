// Prepara lo único que se envía a la IA: datos del cargo, nunca datos del postulante.
// Así se cumple la regla de no enviar CV reales ni datos sensibles a terceros.

const LIMITE_ANTECEDENTES = 1500;

// Patrones de datos personales que se borran de cualquier texto libre antes de enviarlo
const PATRONES_PERSONALES = [
  { nombre: 'correo', patron: /[\w.+-]+@[\w-]+(\.[\w-]+)+/g, reemplazo: '[correo eliminado]' },
  { nombre: 'rut', patron: /\b\d{1,2}\.?\d{3}\.?\d{3}-?[\dkK]\b/g, reemplazo: '[RUT eliminado]' },
  { nombre: 'telefono', patron: /(\+?56\s?)?(\(?\d{1,2}\)?\s?)?\d{4}\s?\d{4}\b/g, reemplazo: '[teléfono eliminado]' },
];

const texto = (valor) => String(valor ?? '').trim();

/**
 * Borra correos, RUT y teléfonos de un texto libre.
 * Retorna el texto limpio y qué tipos de datos se eliminaron.
 */
export const eliminarDatosPersonales = (valor) => {
  let limpio = texto(valor);
  const eliminados = [];
  for (const { nombre, patron, reemplazo } of PATRONES_PERSONALES) {
    const resultado = limpio.replace(patron, reemplazo);
    if (resultado !== limpio) eliminados.push(nombre);
    limpio = resultado;
  }
  return { texto: limpio, eliminados };
};

// Lo que nunca sale del sistema; se muestra en pantalla para que el analista lo vea
export const DATOS_EXCLUIDOS = [
  'Nombre del postulante',
  'Correo y teléfono',
  'Archivo CV',
  'Observaciones y resultado de la evaluación',
  'Nombre del profesional responsable',
];

/**
 * Arma los datos que se envían a la IA a partir de la solicitud y su oferta.
 * Solo usa información del cargo y, si el analista lo decide, notas anonimizadas.
 */
export const construirDatosParaIA = (solicitud, antecedentes) => {
  const notas = eliminarDatosPersonales(antecedentes);
  if (notas.texto.length > LIMITE_ANTECEDENTES) {
    return { error: `Los antecedentes no pueden superar ${LIMITE_ANTECEDENTES} caracteres.` };
  }

  const cargo = {
    cargo: texto(solicitud.cargoOferta || solicitud.cargo),
    familiaCargo: texto(solicitud.familiaCargo),
  };
  // Los textos de la oferta también pasan por el filtro, por si alguien escribió un contacto en ellos
  for (const campo of ['descripcion', 'funciones', 'requisitos']) {
    const valor = eliminarDatosPersonales(solicitud[campo]).texto;
    if (valor) cargo[campo] = valor;
  }

  const datosEnviados = { ...cargo };
  if (notas.texto) datosEnviados.antecedentesAnonimizados = notas.texto;

  return { datosEnviados, datosEliminados: notas.eliminados };
};
