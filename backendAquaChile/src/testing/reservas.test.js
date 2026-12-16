import { crearBDFalsa, ejecutar, errorMySQL, USUARIOS } from './apoyo/entorno.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  agendarEntrevista,
  obtenerReserva,
  reprogramarEntrevista,
  validarReserva,
} from '../controllers/reservaController.js';
import apiRouter from '../routes/api.js';
import { establecerFetchCalendar } from '../services/googleCalendar.js';

const bd = crearBDFalsa();
await bd.inicializar();

const CREDENCIALES = {
  GOOGLE_CALENDAR_CLIENT_ID: 'cliente-prueba',
  GOOGLE_CALENDAR_CLIENT_SECRET: 'secreto-prueba',
  GOOGLE_CALENDAR_REFRESH_TOKEN: 'refresh-prueba',
  CORREO_PROYECTO: 'proyecto.demo@gmail.com',
};

// Google simulado: registra las llamadas y responde según el método
let llamadasGoogle = [];
let respuestasGoogle = {};
const respuesta = (cuerpo, status = 200) => ({ ok: status < 300, status, json: async () => cuerpo });

test.beforeEach((t) => {
  bd.reiniciar();
  Object.assign(process.env, CREDENCIALES);
  llamadasGoogle = [];
  respuestasGoogle = {
    POST: () => respuesta({ id: 'evento-9', hangoutLink: 'https://meet.google.com/aaa-bbbb-ccc', htmlLink: 'https://calendar/evento-9' }),
    PATCH: () => respuesta({ id: 'evento-9', hangoutLink: 'https://meet.google.com/aaa-bbbb-ccc', htmlLink: 'https://calendar/evento-9' }),
    DELETE: () => respuesta(null, 204),
  };
  establecerFetchCalendar(async (url, opciones = {}) => {
    if (/oauth2/.test(url)) return respuesta({ access_token: 'ya29.prueba', expires_in: 3599 });
    llamadasGoogle.push({ url, metodo: opciones.method, cuerpo: opciones.body ? JSON.parse(opciones.body) : null });
    return respuestasGoogle[opciones.method](url, opciones);
  });
  t.mock.method(console, 'error', () => {});
});
test.afterEach(() => {
  for (const clave of Object.keys(CREDENCIALES)) process.env[clave] = '';
});

const manana = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString('sv-SE'); // AAAA-MM-DD local
const datos = (cambios = {}) => ({
  fecha: manana,
  hora: '10:30',
  duracionMinutos: 45,
  invitarCandidato: true,
  invitarEvaluador: true,
  correosAdicionales: [],
  ...cambios,
});

const SOLICITUD = {
  id: 1,
  estado: 'Pendiente',
  evaluador: 'Juan Pérez',
  cargo: 'Operador de Planta',
  nombreCandidato: 'María González',
  correoCandidato: 'mgonzalez@ejemplo.cl',
  correoEvaluador: 'juan@aquachile.cl',
};
const filaReserva = (cambios = {}) => ({
  id: 1,
  solicitudId: 1,
  eventoId: 'evento-9',
  fecha: manana,
  hora: '10:30',
  duracionMinutos: 45,
  participantes: JSON.stringify([
    { rol: 'Candidato', nombre: 'María González', correo: 'mgonzalez@ejemplo.cl', invitadoComo: 'proyecto.demo+mgonzalez@gmail.com' },
  ]),
  meetUrl: 'https://meet.google.com/aaa-bbbb-ccc',
  calendarUrl: 'https://calendar/evento-9',
  estado: 'Agendada',
  reprogramaciones: 0,
  actualizadoEn: '2026-12-16 18:05',
  ...cambios,
});

const agendar = (usuario = USUARIOS.analista, body = datos()) =>
  ejecutar(agendarEntrevista, { params: { id: '1' }, body, usuario });
const reprogramar = (usuario = USUARIOS.analista, body = datos({ hora: '15:00' })) =>
  ejecutar(reprogramarEntrevista, { params: { id: '1' }, body, usuario });

// ---------- Permisos en el router ----------
const rolesDeRuta = (metodo) => {
  const capa = apiRouter.stack.find((c) => c.route?.path === '/solicitudes/:id/reserva' && c.route.methods[metodo]);
  return capa.route.stack.find((m) => m.handle.rolesPermitidos).handle.rolesPermitidos;
};

test('Jefatura solo consulta la reserva; Analista y Evaluador la agendan y reprograman', () => {
  assert.deepEqual(rolesDeRuta('get'), ['Jefatura', 'Analista', 'Evaluador']);
  assert.deepEqual(rolesDeRuta('post'), ['Analista', 'Evaluador']);
  assert.deepEqual(rolesDeRuta('patch'), ['Analista', 'Evaluador']);
});

// ---------- Validaciones ----------
test('valida fecha, hora, duración, jornada y participantes', () => {
  const ahora = new Date(2026, 11, 16, 12, 0);
  const base = { fecha: '2026-12-17', hora: '10:00', duracionMinutos: 60, invitarCandidato: true };
  assert.equal(validarReserva(base, ahora), null);

  assert.match(validarReserva({ ...base, fecha: '17-12-2026' }, ahora), /AAAA-MM-DD/);
  assert.match(validarReserva({ ...base, fecha: '2026-02-30' }, ahora), /no existe/);
  assert.match(validarReserva({ ...base, hora: '9:00' }, ahora), /HH:MM/);
  assert.match(validarReserva({ ...base, duracionMinutos: 20 }, ahora), /30, 45, 60, 90/);
  assert.match(validarReserva({ ...base, hora: '07:30' }, ahora), /entre las 08:00 y las 20:00/);
  assert.match(validarReserva({ ...base, hora: '19:30', duracionMinutos: 45 }, ahora), /entre las 08:00/);
  assert.match(validarReserva({ ...base, fecha: '2026-12-16', hora: '11:00' }, ahora), /futura/);
  assert.match(validarReserva({ ...base, correosAdicionales: 'a@b.cl' }, ahora), /lista/);
  assert.match(validarReserva({ ...base, correosAdicionales: Array(6).fill('a@b.cl') }, ahora), /hasta 5/);
  assert.match(validarReserva({ ...base, correosAdicionales: ['sin-arroba'] }, ahora), /"sin-arroba" no es válido/);
  assert.match(validarReserva({ ...base, invitarCandidato: false }, ahora), /al menos un participante/);
  assert.equal(validarReserva({ ...base, invitarCandidato: false, correosAdicionales: ['tester@correo.cl'] }, ahora), null);
  assert.match(validarReserva(undefined, ahora), /AAAA-MM-DD/);
});

// ---------- Consultar ----------
test('consulta la reserva con sus participantes, o null si no hay', async () => {
  bd.preparar([SOLICITUD], [filaReserva()]);
  const conReserva = await ejecutar(obtenerReserva, { params: { id: '1' }, usuario: USUARIOS.jefatura });
  assert.equal(conReserva.statusCode, 200);
  assert.equal(conReserva.cuerpo.reserva.meetUrl, 'https://meet.google.com/aaa-bbbb-ccc');
  assert.equal(conReserva.cuerpo.reserva.participantes[0].rol, 'Candidato');

  bd.preparar([SOLICITUD], [filaReserva({ participantes: 'no es JSON' })]);
  const daniada = await ejecutar(obtenerReserva, { params: { id: '1' }, usuario: USUARIOS.jefatura });
  assert.deepEqual(daniada.cuerpo.reserva.participantes, []);

  bd.preparar([SOLICITUD], []);
  const sinReserva = await ejecutar(obtenerReserva, { params: { id: '1' }, usuario: USUARIOS.juan });
  assert.deepEqual(sinReserva.cuerpo, { reserva: null });
});

test('al consultar: 404 sin solicitud, 403 a otro evaluador y 500 si MySQL falla', async () => {
  bd.preparar([]);
  assert.equal((await ejecutar(obtenerReserva, { params: { id: '99' }, usuario: USUARIOS.analista })).statusCode, 404);

  bd.preparar([SOLICITUD]);
  assert.equal((await ejecutar(obtenerReserva, { params: { id: '1' }, usuario: USUARIOS.camila })).statusCode, 403);

  bd.preparar(new Error('MySQL caído'));
  assert.equal((await ejecutar(obtenerReserva, { params: { id: '1' }, usuario: USUARIOS.analista })).statusCode, 500);
});

// ---------- Agendar ----------
test('agenda en Calendar con Meet, invita con alias de prueba y guarda la reserva', async () => {
  bd.preparar([SOLICITUD], [], { insertId: 1 }, [filaReserva()]);

  const res = await agendar(USUARIOS.analista, datos({ correosAdicionales: [' Tester@Correo-Prueba.cl '] }));

  assert.equal(res.statusCode, 201);
  assert.equal(res.cuerpo.reserva.eventoId, 'evento-9');
  const [creacion] = llamadasGoogle;
  assert.equal(creacion.metodo, 'POST');
  assert.deepEqual(creacion.cuerpo.attendees, [
    { email: 'proyecto.demo+mgonzalez@gmail.com' },
    { email: 'proyecto.demo+juan@gmail.com' },
    { email: 'tester@correo-prueba.cl' },
  ]);
  assert.match(creacion.cuerpo.summary, /Operador de Planta \(María González\)/);
  assert.doesNotMatch(creacion.cuerpo.description, /mgonzalez|\+56/, 'el evento no lleva datos de contacto');

  const insercion = bd.consultas.find(({ sql }) => /INSERT INTO reservas/.test(sql));
  assert.deepEqual(insercion.params.slice(0, 5), [1, 'evento-9', manana, '10:30', 45]);
  const participantes = JSON.parse(insercion.params[5]);
  assert.deepEqual(participantes.map((p) => p.rol), ['Candidato', 'Evaluador', 'Invitado']);
  assert.equal(participantes[1].correo, 'juan@aquachile.cl');
  assert.equal(insercion.params[6], 'https://meet.google.com/aaa-bbbb-ccc');
  assert.equal(insercion.params[8], USUARIOS.analista.id);
});

test('el evaluador asignado agenda; otro evaluador no', async () => {
  bd.preparar([SOLICITUD], [], { insertId: 1 }, [filaReserva()]);
  assert.equal((await agendar(USUARIOS.juan)).statusCode, 201);

  bd.preparar([SOLICITUD]);
  const ajeno = await agendar(USUARIOS.camila);
  assert.equal(ajeno.statusCode, 403);
  assert.equal(llamadasGoogle.length, 1, 'no llama a Google si no tiene permiso');
});

test('rechaza datos inválidos y solicitudes inexistentes o cerradas sin llamar a Google', async () => {
  assert.equal((await agendar(USUARIOS.analista, datos({ hora: '23:00' }))).statusCode, 400);

  bd.preparar([]);
  assert.equal((await agendar()).statusCode, 404);

  bd.preparar([{ ...SOLICITUD, estado: 'Finalizada' }]);
  const cerrada = await agendar();
  assert.equal(cerrada.statusCode, 409);
  assert.match(cerrada.cuerpo.error, /finalizada/);

  bd.preparar([{ ...SOLICITUD, correoEvaluador: null }]);
  assert.match((await agendar()).cuerpo.error, /no tiene una cuenta con correo/);

  assert.equal(llamadasGoogle.length, 0);
});

test('sin correo de prueba, las cuentas ficticias no se pueden invitar', async () => {
  process.env.CORREO_PROYECTO = '';
  bd.preparar([SOLICITUD]);
  const res = await agendar();
  assert.equal(res.statusCode, 400);
  assert.match(res.cuerpo.error, /CORREO_PROYECTO/);
});

test('responde 503 si Calendar no está configurado y 409 si ya hay entrevista', async () => {
  process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = '';
  bd.preparar([SOLICITUD]);
  const sinCalendar = await agendar();
  assert.equal(sinCalendar.statusCode, 503);
  assert.match(sinCalendar.cuerpo.error, /no está configurado/);

  process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-prueba';
  bd.preparar([SOLICITUD], [filaReserva()]);
  const repetida = await agendar();
  assert.equal(repetida.statusCode, 409);
  assert.match(repetida.cuerpo.error, /reprogramar/);
  assert.equal(llamadasGoogle.length, 0);
});

test('si Google rechaza el evento responde 502 y no guarda nada', async () => {
  respuestasGoogle.POST = () => respuesta({ error: { message: 'Invalid Credentials' } }, 401);
  bd.preparar([SOLICITUD], []);

  const res = await agendar();

  assert.equal(res.statusCode, 502);
  assert.match(res.cuerpo.error, /Invalid Credentials/);
  assert.equal(bd.consultas.some(({ sql }) => /INSERT INTO reservas/.test(sql)), false);
});

test('si MySQL no guarda la reserva, elimina el evento para no dejarlo huérfano', async () => {
  bd.preparar([SOLICITUD], [], new Error('MySQL caído'));
  const caido = await agendar();
  assert.equal(caido.statusCode, 500);
  assert.deepEqual(llamadasGoogle.map((l) => l.metodo), ['POST', 'DELETE']);
  assert.match(llamadasGoogle[1].url, /events\/evento-9/);

  // Dos personas agendan a la vez: la segunda recibe 409 y su evento también se elimina
  llamadasGoogle = [];
  respuestasGoogle.DELETE = () => respuesta({ error: { message: 'Forbidden' } }, 403);
  bd.preparar([SOLICITUD], [], errorMySQL('ER_DUP_ENTRY'));
  const duplicada = await agendar();
  assert.equal(duplicada.statusCode, 409);
  assert.deepEqual(llamadasGoogle.map((l) => l.metodo), ['POST', 'DELETE']);
});

test('un error inesperado de red responde 500', async () => {
  establecerFetchCalendar(async () => {
    throw new TypeError('fetch failed');
  });
  bd.preparar([SOLICITUD], []);
  assert.equal((await agendar()).statusCode, 500);

  bd.preparar([SOLICITUD], [filaReserva()]);
  assert.equal((await reprogramar()).statusCode, 500);
});

// ---------- Reprogramar ----------
test('reprograma el mismo evento y marca la reserva como Reprogramada', async () => {
  bd.preparar([SOLICITUD], [filaReserva()], { affectedRows: 1 }, [filaReserva({ hora: '15:00', estado: 'Reprogramada', reprogramaciones: 1 })]);

  const res = await reprogramar(USUARIOS.juan, datos({ hora: '15:00', invitarEvaluador: false }));

  assert.equal(res.statusCode, 200);
  assert.equal(res.cuerpo.reserva.estado, 'Reprogramada');
  const [cambio] = llamadasGoogle;
  assert.equal(cambio.metodo, 'PATCH');
  assert.match(cambio.url, /events\/evento-9\?/);
  assert.equal(cambio.cuerpo.start.dateTime, `${manana}T15:00:00`);
  assert.deepEqual(cambio.cuerpo.attendees, [{ email: 'proyecto.demo+mgonzalez@gmail.com' }]);

  const actualizacion = bd.consultas.find(({ sql }) => /UPDATE reservas/.test(sql));
  assert.match(actualizacion.sql, /estado = 'Reprogramada'/);
  assert.match(actualizacion.sql, /reprogramaciones = reprogramaciones \+ 1/);
  assert.deepEqual(actualizacion.params.slice(0, 3), [manana, '15:00', 45]);
  assert.equal(actualizacion.params.at(-1), 1);
});

test('no reprograma sin reserva previa, con datos inválidos ni si Google falla', async () => {
  bd.preparar([SOLICITUD], []);
  const sinReserva = await reprogramar();
  assert.equal(sinReserva.statusCode, 404);
  assert.match(sinReserva.cuerpo.error, /no tiene una entrevista agendada/);

  assert.equal((await reprogramar(USUARIOS.analista, datos({ duracionMinutos: 15 }))).statusCode, 400);

  respuestasGoogle.PATCH = () => respuesta({ error: { message: 'Not Found' } }, 404);
  bd.preparar([SOLICITUD], [filaReserva()]);
  const falloGoogle = await reprogramar();
  assert.equal(falloGoogle.statusCode, 502);
  assert.equal(bd.consultas.some(({ sql }) => /UPDATE reservas/.test(sql)), false);
});

test('si MySQL no guarda el cambio, el evento vuelve a su horario anterior', async () => {
  bd.preparar([SOLICITUD], [filaReserva()], new Error('MySQL caído'));
  const res = await reprogramar();
  assert.equal(res.statusCode, 500);
  assert.deepEqual(llamadasGoogle.map((l) => l.metodo), ['PATCH', 'PATCH']);
  assert.equal(llamadasGoogle[1].cuerpo.start.dateTime, `${manana}T10:30:00`);
  assert.deepEqual(llamadasGoogle[1].cuerpo.attendees, [{ email: 'proyecto.demo+mgonzalez@gmail.com' }]);

  // Aunque la reversión también falle, la respuesta sigue siendo un error controlado
  llamadasGoogle = [];
  let patches = 0;
  respuestasGoogle.PATCH = () => (++patches === 1 ? respuesta({ id: 'evento-9' }) : respuesta({ error: { message: 'Forbidden' } }, 403));
  bd.preparar([SOLICITUD], [filaReserva()], new Error('MySQL caído'));
  assert.equal((await reprogramar()).statusCode, 500);
});
