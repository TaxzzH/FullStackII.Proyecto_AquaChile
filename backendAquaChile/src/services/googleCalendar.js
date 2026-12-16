// Entrevistas en Google Calendar con enlace de Google Meet (API REST v3), con fetch nativo y sin paquetes extra.
// Usa un refresh token OAuth con el permiso calendar.events. Las credenciales viven solo en el .env del backend:
// el navegador nunca habla con Google, solo con nuestra API.

const URL_TOKEN = 'https://oauth2.googleapis.com/token';
const URL_CALENDAR = 'https://www.googleapis.com/calendar/v3/calendars';
export const ZONA_HORARIA = 'America/Santiago';

// Dominios de las cuentas ficticias del proyecto: esos correos no existen o no son nuestros,
// así que la invitación se envía a un alias del correo de prueba (CORREO_PROYECTO).
const DOMINIOS_FICTICIOS_POR_DEFECTO = 'aquachile.cl,ejemplo.cl,ejemplo.com';

let fetchCalendar = (...args) => fetch(...args);
let tokenEnCache = null;

// Solo para pruebas: reemplaza fetch y limpia el token guardado en memoria
export const establecerFetchCalendar = (fn) => {
  fetchCalendar = fn;
  tokenEnCache = null;
};

// Si no hay credenciales propias de Calendar, reutiliza el cliente OAuth de Drive
const credenciales = () => ({
  clientId: process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_DRIVE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.GOOGLE_DRIVE_CLIENT_SECRET,
  refreshToken: process.env.GOOGLE_CALENDAR_REFRESH_TOKEN,
});

export const calendarConfigurado = () => {
  const { clientId, clientSecret, refreshToken } = credenciales();
  return Boolean(clientId && clientSecret && refreshToken);
};

const idCalendario = () => encodeURIComponent(process.env.GOOGLE_CALENDAR_ID || 'primary');

export class ErrorCalendar extends Error {}

const leerRespuesta = async (respuesta, accion) => {
  const cuerpo = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    throw new ErrorCalendar(
      `Google Calendar no pudo ${accion} (${respuesta.status}): ${cuerpo?.error?.message ?? cuerpo?.error ?? 'sin detalle'}`
    );
  }
  return cuerpo;
};

// Cambia el refresh token por un token de acceso (dura ~1 hora) y lo reutiliza mientras sea válido
const obtenerTokenAcceso = async () => {
  if (tokenEnCache && tokenEnCache.venceEn > Date.now()) return tokenEnCache.valor;

  const { clientId, clientSecret, refreshToken } = credenciales();
  const respuesta = await fetchCalendar(URL_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const cuerpo = await leerRespuesta(respuesta, 'renovar el acceso');
  tokenEnCache = { valor: cuerpo.access_token, venceEn: Date.now() + (Number(cuerpo.expires_in) - 60) * 1000 };
  return tokenEnCache.valor;
};

const pedirCalendar = async (ruta, opciones) => {
  const token = await obtenerTokenAcceso();
  return fetchCalendar(`${URL_CALENDAR}/${idCalendario()}${ruta}`, {
    ...opciones,
    headers: { ...opciones?.headers, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
};

/**
 * Decide a qué correo llega la invitación de cada participante.
 * Las cuentas ficticias (@aquachile.cl, @ejemplo.cl) se redirigen a un alias del correo de prueba:
 * juan@aquachile.cl → proyecto+juan@gmail.com. Así nunca se escribe a un dominio real de AquaChile.
 * Retorna null si el correo es ficticio y no hay correo de prueba configurado.
 */
export const correoDeInvitacion = (correo) => {
  const limpio = String(correo ?? '').trim().toLowerCase();
  const [local, dominio] = limpio.split('@');
  const ficticios = (process.env.CALENDAR_DOMINIOS_FICTICIOS || DOMINIOS_FICTICIOS_POR_DEFECTO)
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  if (!ficticios.includes(dominio)) return limpio;

  const [localPrueba, dominioPrueba] = String(process.env.CORREO_PROYECTO ?? '').trim().toLowerCase().split('@');
  if (!localPrueba || !dominioPrueba) return null;
  const alias = local.replace(/[^a-z0-9]/g, '') || 'participante';
  return `${localPrueba}+${alias}@${dominioPrueba}`;
};

// Hora de término: suma los minutos a la hora de inicio (las entrevistas no cruzan la medianoche)
const sumarMinutos = (hora, minutos) => {
  const [h, m] = hora.split(':').map(Number);
  const total = h * 60 + m + minutos;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const horario = ({ fecha, hora, duracionMinutos }) => ({
  start: { dateTime: `${fecha}T${hora}:00`, timeZone: ZONA_HORARIA },
  end: { dateTime: `${fecha}T${sumarMinutos(hora, duracionMinutos)}:00`, timeZone: ZONA_HORARIA },
});

const enlaceMeet = (evento) =>
  evento?.hangoutLink ??
  evento?.conferenceData?.entryPoints?.find((entrada) => entrada.entryPointType === 'video')?.uri ??
  null;

const resumenEvento = (evento) => ({
  eventoId: evento.id,
  meetUrl: enlaceMeet(evento),
  calendarUrl: evento.htmlLink ?? null,
});

/**
 * Crea el evento con enlace de Meet y envía las invitaciones (sendUpdates=all).
 * `invitados` son los correos a los que Google enviará la invitación.
 */
export const crearEventoEntrevista = async ({ titulo, descripcion, fecha, hora, duracionMinutos, invitados, solicitudId }) => {
  const respuesta = await pedirCalendar('/events?conferenceDataVersion=1&sendUpdates=all', {
    method: 'POST',
    body: JSON.stringify({
      summary: titulo,
      description: descripcion,
      ...horario({ fecha, hora, duracionMinutos }),
      attendees: invitados.map((email) => ({ email })),
      conferenceData: {
        createRequest: {
          requestId: `aquachile-${solicitudId}-${Date.now()}`,
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
      reminders: { useDefault: true },
    }),
  });
  let evento = await leerRespuesta(respuesta, 'crear el evento');

  // A veces Google genera el enlace de Meet unos segundos después: se consulta una vez más
  if (!enlaceMeet(evento)) {
    const consulta = await pedirCalendar(`/events/${encodeURIComponent(evento.id)}`, { method: 'GET' });
    evento = await leerRespuesta(consulta, 'consultar el evento');
  }
  return resumenEvento(evento);
};

// Cambia fecha, hora e invitados del evento y avisa a los participantes
export const reprogramarEvento = async (eventoId, { fecha, hora, duracionMinutos, invitados }) => {
  const respuesta = await pedirCalendar(`/events/${encodeURIComponent(eventoId)}?conferenceDataVersion=1&sendUpdates=all`, {
    method: 'PATCH',
    body: JSON.stringify({
      ...horario({ fecha, hora, duracionMinutos }),
      attendees: invitados.map((email) => ({ email })),
    }),
  });
  return resumenEvento(await leerRespuesta(respuesta, 'reprogramar el evento'));
};

// Se usa para deshacer un evento recién creado si la base de datos no pudo guardarlo
export const eliminarEvento = async (eventoId) => {
  const respuesta = await pedirCalendar(`/events/${encodeURIComponent(eventoId)}?sendUpdates=none`, { method: 'DELETE' });
  if (!respuesta.ok && respuesta.status !== 404 && respuesta.status !== 410) {
    await leerRespuesta(respuesta, 'eliminar el evento');
  }
};
