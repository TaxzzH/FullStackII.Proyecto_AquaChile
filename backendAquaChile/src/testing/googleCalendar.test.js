import './apoyo/entorno.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ErrorCalendar,
  calendarConfigurado,
  correoDeInvitacion,
  crearEventoEntrevista,
  eliminarEvento,
  establecerFetchCalendar,
  reprogramarEvento,
} from '../services/googleCalendar.js';

// Las pruebas nunca llaman a Google: fetch se reemplaza por respuestas simuladas
const CREDENCIALES = {
  GOOGLE_CALENDAR_CLIENT_ID: 'cliente-prueba',
  GOOGLE_CALENDAR_CLIENT_SECRET: 'secreto-prueba',
  GOOGLE_CALENDAR_REFRESH_TOKEN: 'refresh-prueba',
};
const VARIABLES = [
  ...Object.keys(CREDENCIALES),
  'GOOGLE_DRIVE_CLIENT_ID',
  'GOOGLE_DRIVE_CLIENT_SECRET',
  'GOOGLE_CALENDAR_ID',
  'CALENDAR_DOMINIOS_FICTICIOS',
  'CORREO_PROYECTO',
];

const configurar = () => Object.assign(process.env, CREDENCIALES);
test.afterEach(() => {
  for (const clave of VARIABLES) process.env[clave] = '';
});

const respuesta = (cuerpo, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => cuerpo,
});

const simularGoogle = (rutas) => {
  const llamadas = [];
  establecerFetchCalendar(async (url, opciones = {}) => {
    llamadas.push({ url, ...opciones });
    const metodo = opciones.method ?? 'GET';
    const ruta = rutas.find(([m, patron]) => m === metodo && patron.test(url));
    if (!ruta) throw new Error(`Llamada no esperada: ${metodo} ${url}`);
    return ruta[2](url, opciones);
  });
  return llamadas;
};

const TOKEN_OK = ['POST', /oauth2\.googleapis\.com\/token/, () => respuesta({ access_token: 'ya29.prueba', expires_in: 3599 })];
const EVENTO = {
  id: 'evento-1',
  hangoutLink: 'https://meet.google.com/abc-defg-hij',
  htmlLink: 'https://www.google.com/calendar/event?eid=1',
};
const datosEntrevista = {
  titulo: 'Entrevista psicolaboral — Analista de Calidad (Valentina Rojas)',
  descripcion: 'Solicitud N.° 7',
  fecha: '2026-12-21',
  hora: '10:30',
  duracionMinutos: 45,
  invitados: ['valentina@correo-prueba.cl', 'proyecto+juan@gmail.com'],
  solicitudId: 7,
};

// ---------- Configuración ----------
test('necesita client id, secreto y refresh token; reutiliza el cliente OAuth de Drive', () => {
  assert.equal(calendarConfigurado(), false);

  process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-prueba';
  assert.equal(calendarConfigurado(), false);

  process.env.GOOGLE_DRIVE_CLIENT_ID = 'cliente-drive';
  process.env.GOOGLE_DRIVE_CLIENT_SECRET = 'secreto-drive';
  assert.equal(calendarConfigurado(), true);
});

// ---------- Destinatarios de prueba ----------
test('las cuentas ficticias se invitan con un alias del correo de prueba', () => {
  process.env.CORREO_PROYECTO = 'Proyecto.Demo@gmail.com';
  assert.equal(correoDeInvitacion('juan@aquachile.cl'), 'proyecto.demo+juan@gmail.com');
  assert.equal(correoDeInvitacion('M.Gonzalez@Ejemplo.cl'), 'proyecto.demo+mgonzalez@gmail.com');
  assert.equal(correoDeInvitacion('---@ejemplo.com'), 'proyecto.demo+participante@gmail.com');
  // Un correo de prueba real se invita tal cual
  assert.equal(correoDeInvitacion(' Tester@Correo-Prueba.cl '), 'tester@correo-prueba.cl');
});

test('sin correo de prueba, una cuenta ficticia no recibe invitación', () => {
  assert.equal(correoDeInvitacion('juan@aquachile.cl'), null);
});

test('los dominios ficticios se pueden cambiar en el .env', () => {
  process.env.CORREO_PROYECTO = 'demo@gmail.com';
  process.env.CALENDAR_DOMINIOS_FICTICIOS = 'empresa-falsa.cl';
  assert.equal(correoDeInvitacion('ana@empresa-falsa.cl'), 'demo+ana@gmail.com');
  assert.equal(correoDeInvitacion('juan@aquachile.cl'), 'juan@aquachile.cl');
});

// ---------- Crear evento con Meet ----------
test('crea el evento con Meet, invitados y horario de Chile, y envía las invitaciones', async () => {
  configurar();
  process.env.GOOGLE_CALENDAR_ID = 'agenda@group.calendar.google.com';
  const llamadas = simularGoogle([TOKEN_OK, ['POST', /\/events\?/, () => respuesta(EVENTO)]]);

  const resultado = await crearEventoEntrevista(datosEntrevista);

  assert.deepEqual(resultado, {
    eventoId: 'evento-1',
    meetUrl: 'https://meet.google.com/abc-defg-hij',
    calendarUrl: 'https://www.google.com/calendar/event?eid=1',
  });
  const [token, creacion] = llamadas;
  assert.equal(token.body.get('refresh_token'), 'refresh-prueba');
  assert.match(creacion.url, /calendars\/agenda%40group\.calendar\.google\.com\/events/);
  assert.match(creacion.url, /conferenceDataVersion=1/);
  assert.match(creacion.url, /sendUpdates=all/);
  assert.equal(creacion.headers.Authorization, 'Bearer ya29.prueba');

  const evento = JSON.parse(creacion.body);
  assert.deepEqual(evento.start, { dateTime: '2026-12-21T10:30:00', timeZone: 'America/Santiago' });
  assert.deepEqual(evento.end, { dateTime: '2026-12-21T11:15:00', timeZone: 'America/Santiago' });
  assert.deepEqual(evento.attendees, [{ email: 'valentina@correo-prueba.cl' }, { email: 'proyecto+juan@gmail.com' }]);
  assert.equal(evento.conferenceData.createRequest.conferenceSolutionKey.type, 'hangoutsMeet');
  assert.match(evento.conferenceData.createRequest.requestId, /^aquachile-7-/);
});

test('si el enlace de Meet aún no está listo, consulta el evento otra vez', async () => {
  configurar();
  const llamadas = simularGoogle([
    TOKEN_OK,
    ['POST', /\/events\?/, () => respuesta({ id: 'evento-2', conferenceData: { createRequest: { status: { statusCode: 'pending' } } } })],
    [
      'GET',
      /\/events\/evento-2$/,
      () =>
        respuesta({
          id: 'evento-2',
          conferenceData: { entryPoints: [{ entryPointType: 'phone', uri: 'tel:+56' }, { entryPointType: 'video', uri: 'https://meet.google.com/xyz' }] },
        }),
    ],
  ]);

  const resultado = await crearEventoEntrevista(datosEntrevista);

  assert.equal(resultado.meetUrl, 'https://meet.google.com/xyz');
  assert.equal(resultado.calendarUrl, null);
  assert.equal(llamadas.filter((l) => /oauth2/.test(l.url)).length, 1, 'reutiliza el token de acceso');
});

test('informa el error de Google con su mensaje', async () => {
  configurar();
  simularGoogle([TOKEN_OK, ['POST', /\/events\?/, () => respuesta({ error: { message: 'Invalid Credentials' } }, 401)]]);
  await assert.rejects(crearEventoEntrevista(datosEntrevista), (error) => {
    assert.ok(error instanceof ErrorCalendar);
    assert.match(error.message, /crear el evento \(401\): Invalid Credentials/);
    return true;
  });

  simularGoogle([['POST', /oauth2/, () => respuesta({ error: 'invalid_grant' }, 400)]]);
  await assert.rejects(crearEventoEntrevista(datosEntrevista), /renovar el acceso \(400\): invalid_grant/);

  simularGoogle([['POST', /oauth2/, () => ({ ok: false, status: 500, json: async () => { throw new Error('sin JSON'); } })]]);
  await assert.rejects(crearEventoEntrevista(datosEntrevista), /sin detalle/);
});

// ---------- Reprogramar y eliminar ----------
test('reprograma el mismo evento y avisa a los participantes', async () => {
  configurar();
  const llamadas = simularGoogle([TOKEN_OK, ['PATCH', /\/events\/evento-1\?/, () => respuesta(EVENTO)]]);

  const resultado = await reprogramarEvento('evento-1', { ...datosEntrevista, hora: '19:30', duracionMinutos: 30 });

  assert.equal(resultado.eventoId, 'evento-1');
  const patch = llamadas.at(-1);
  assert.match(patch.url, /sendUpdates=all/);
  const cambios = JSON.parse(patch.body);
  assert.equal(cambios.start.dateTime, '2026-12-21T19:30:00');
  assert.equal(cambios.end.dateTime, '2026-12-21T20:00:00');
  assert.equal(cambios.attendees.length, 2);
});

test('eliminar ignora un evento que ya no existe, pero informa otros errores', async () => {
  configurar();
  simularGoogle([TOKEN_OK, ['DELETE', /\/events\/evento-1\?sendUpdates=none/, () => respuesta(null, 204)]]);
  await eliminarEvento('evento-1');

  simularGoogle([TOKEN_OK, ['DELETE', /\/events\//, () => respuesta({ error: { message: 'Gone' } }, 410)]]);
  await eliminarEvento('evento-1');

  simularGoogle([TOKEN_OK, ['DELETE', /\/events\//, () => respuesta({ error: { message: 'Forbidden' } }, 403)]]);
  await assert.rejects(eliminarEvento('evento-1'), /eliminar el evento \(403\): Forbidden/);
});
