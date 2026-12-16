const URL_RESEND = 'https://api.resend.com/emails';
const REMITENTE_POR_DEFECTO = 'AquaChile <onboarding@resend.dev>';

const escaparHTML = (valor) =>
  String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[caracter]);

const textoAsunto = (valor) => String(valor ?? '').replace(/[\r\n]/g, ' ').slice(0, 150);

export const enviarRegistroPostulacion = async (datos, { fetchImpl = fetch } = {}) => {
  const clave = process.env.RESEND_API_KEY;
  const destinatario = process.env.CORREO_PROYECTO;
  if (!clave || !destinatario) {
    return {
      enviada: false,
      error: 'Faltan RESEND_API_KEY o CORREO_PROYECTO en el .env del backend.',
    };
  }

  const asunto = `Nueva postulación: ${textoAsunto(datos.cargo)}`;
  const campos = [
    ['Postulante', datos.nombre],
    ['Correo', datos.correo],
    ['Teléfono', datos.telefono],
    ['Oferta', datos.cargo],
    ['Evaluador asignado', datos.evaluador],
    ['Fecha de postulación', datos.fecha],
    ['ID de solicitud', datos.solicitudId],
    ['ID de postulación', datos.postulacionId],
  ];
  const texto = campos.map(([etiqueta, valor]) => `${etiqueta}: ${valor}`).join('\n');
  const html = [
    '<h1>Nueva postulación recibida</h1>',
    '<p>Se registró una postulación en el portal de AquaChile.</p>',
    '<table>',
    ...campos.map(([etiqueta, valor]) =>
      `<tr><th align="left">${escaparHTML(etiqueta)}</th><td>${escaparHTML(valor)}</td></tr>`
    ),
    '</table>',
    '<p>El CV se almacenó en la carpeta privada asociada. No se adjunta a este correo.</p>',
  ].join('');

  let respuesta;
  try {
    respuesta = await fetchImpl(URL_RESEND, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${clave}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || REMITENTE_POR_DEFECTO,
        to: [destinatario],
        subject: asunto,
        text: texto,
        html,
      }),
    });
  } catch (error) {
    return { enviada: false, error: `No se pudo conectar con Resend: ${error.message}` };
  }

  const cuerpo = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    return {
      enviada: false,
      error: cuerpo?.message ?? cuerpo?.error ?? `Resend respondió con estado ${respuesta.status}.`,
    };
  }
  if (!cuerpo?.id) {
    return { enviada: false, error: 'Resend aceptó la solicitud, pero no devolvió un identificador de correo.' };
  }

  return { enviada: true, id: cuerpo.id };
};
