import { crearBDFalsa, ejecutar, errorMySQL, USUARIOS } from './apoyo/entorno.js';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';
import {
  actualizarCandidato,
  crearCandidato,
  crearPostulacion,
  crearSolicitud,
  evaluarSolicitud,
  iniciarEvaluacion,
  obtenerCandidatos,
  obtenerEstadisticas,
  obtenerSolicitud,
  obtenerSolicitudes,
  resetearDatos,
} from '../controllers/postulacionController.js';

const bd = crearBDFalsa();
await bd.inicializar();

test.beforeEach((t) => {
  bd.reiniciar();
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'info', () => {});
});

const carpetasCV = async () => (await readdir(process.env.UPLOADS_DIR)).length;
const hoy = new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD en hora local
const falloMySQL = () => new Error('MySQL caído');

// ---------- Postulación pública con CV ----------
const pdf = { originalname: 'mi-cv.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7 cv'), size: 11 };
const formulario = { nombre: 'Valentina Rojas', correo: 'Valentina@Ejemplo.cl', telefono: '+56 9 1234 5678', ofertaId: '2' };
const ofertaPublicada = [{ id: 2, cargo: 'Analista de Calidad', categoria: 'Calidad' }];
const postular = (body = formulario, file = pdf) => ejecutar(crearPostulacion, { body, file });

// Bloqueo de MySQL (GET_LOCK) para que dos postulaciones simultáneas no elijan al mismo evaluador
const BLOQUEO = [{ adquirido: 1 }];
const EVALUADORES = [
  { id: 3, nombre: 'Juan Pérez', solicitudesAsignadas: 4 },
  { id: 4, nombre: 'Camila Fuentes', solicitudesAsignadas: 0 },
];

test('una postulación nueva crea candidato, solicitud Pendiente asignada al evaluador menos cargado y postulación con CV', async () => {
  const antes = await carpetasCV();
  bd.preparar(BLOQUEO, ofertaPublicada, [], { insertId: 30 }, [], EVALUADORES, { insertId: 40 }, { insertId: 50 });

  const res = await postular();

  assert.equal(res.statusCode, 201);
  assert.deepEqual(
    { candidatoId: res.cuerpo.candidatoId, solicitudId: res.cuerpo.solicitudId, postulacionId: res.cuerpo.postulacionId },
    { candidatoId: 30, solicitudId: 40, postulacionId: 50 }
  );
  assert.deepEqual(bd.eventos, ['beginTransaction', 'commit', 'release']);

  const [bloqueo, , , candidato, , , solicitud, postulacion, liberacion] = bd.consultas;
  assert.match(bloqueo.sql, /GET_LOCK/);
  assert.deepEqual(candidato.params, ['Valentina Rojas', 'valentina@ejemplo.cl', '+56 9 1234 5678', 'Analista de Calidad', 'Calidad']);
  assert.equal(solicitud.params[3], hoy);
  assert.equal(solicitud.params[4], 'Pendiente');
  assert.equal(solicitud.params[5], 'Camila Fuentes');
  assert.match(postulacion.params[3], /^Valentina-Rojas-/);
  assert.equal(postulacion.params[4], 'mi-cv.pdf');
  assert.match(liberacion.sql, /RELEASE_LOCK/);
  assert.equal(await carpetasCV(), antes + 1);
});

test('si el candidato ya existe actualiza sus datos en vez de duplicarlo', async () => {
  // Además, si falla liberar el bloqueo la postulación igual queda registrada
  bd.preparar(BLOQUEO, ofertaPublicada, [{ id: 8 }], { affectedRows: 1 }, [], EVALUADORES, { insertId: 41 }, { insertId: 51 }, new Error('conexión cerrada'));
  const res = await postular();
  assert.equal(res.statusCode, 201);
  assert.equal(res.cuerpo.candidatoId, 8);
  assert.match(bd.consultas[3].sql, /^UPDATE candidatos/);
});

test('envía un registro interno tras confirmar la postulación sin adjuntar el CV', async (t) => {
  const claveAnterior = process.env.RESEND_API_KEY;
  const correoAnterior = process.env.CORREO_PROYECTO;
  process.env.RESEND_API_KEY = 're-prueba';
  process.env.CORREO_PROYECTO = 'aqua.proyecto@gmail.com';
  let mensaje;
  t.mock.method(globalThis, 'fetch', async (url, opciones) => {
    assert.ok(bd.eventos.includes('commit'), 'el correo se envía después de guardar la postulación');
    assert.match(url, /api\.resend\.com\/emails$/);
    mensaje = JSON.parse(opciones.body);
    return { ok: true, json: async () => ({ id: 'email-postulacion-1' }) };
  });
  bd.preparar(BLOQUEO, ofertaPublicada, [], { insertId: 30 }, [], EVALUADORES, { insertId: 40 }, { insertId: 50 });

  try {
    const respuesta = await postular();
    assert.equal(respuesta.statusCode, 201);
    assert.deepEqual(respuesta.cuerpo.notificacion, { enviada: true });
    assert.deepEqual(mensaje.to, ['aqua.proyecto@gmail.com']);
    assert.match(mensaje.text, /Valentina Rojas/);
    assert.match(mensaje.text, /Analista de Calidad/);
    assert.equal('attachments' in mensaje, false);
  } finally {
    if (claveAnterior === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = claveAnterior;
    if (correoAnterior === undefined) delete process.env.CORREO_PROYECTO;
    else process.env.CORREO_PROYECTO = correoAnterior;
  }
});

test('responde 503 si no logra el bloqueo de asignación o no hay evaluadores activos', async () => {
  bd.preparar([{ adquirido: 0 }]);
  const ocupado = await postular();
  assert.equal(ocupado.statusCode, 503);
  assert.deepEqual(bd.eventos, ['release']); // ni siquiera abrió la transacción

  bd.reiniciar();
  bd.preparar(BLOQUEO, ofertaPublicada, [], { insertId: 30 }, [], []);
  const sinEvaluadores = await postular();
  assert.equal(sinEvaluadores.statusCode, 503);
  assert.match(sinEvaluadores.cuerpo.error, /No hay Evaluadores activos/);
  assert.ok(bd.eventos.includes('rollback'));
});

test('valida el formulario y el CV antes de tocar la base de datos', async () => {
  const casos = [
    [{ ...formulario, nombre: '' }, pdf, /obligatorios/],
    [{ ...formulario, nombre: 'Al' }, pdf, /3 caracteres/],
    [{ ...formulario, correo: 'sin-arroba' }, pdf, /correo/],
    [{ ...formulario, telefono: '22 123 4567' }, pdf, /celular chileno/],
    [formulario, null, /adjuntar tu CV/],
    [formulario, { ...pdf, buffer: Buffer.from('no soy un PDF') }, /contenido del archivo/],
    [{ ...formulario, ofertaId: 'abc' }, pdf, /oferta válida/],
  ];
  for (const [body, file, mensaje] of casos) {
    const res = await postular(body, file);
    assert.equal(res.statusCode, 400);
    assert.match(res.cuerpo.error, mensaje);
  }
  assert.equal(bd.consultas.length, 0);
});

test('rechaza ofertas despublicadas, datos inválidos de la oferta y postulaciones repetidas', async () => {
  bd.preparar(BLOQUEO, []);
  assert.equal((await postular()).statusCode, 404);
  assert.deepEqual(bd.eventos, ['beginTransaction', 'rollback', 'release']);

  bd.preparar(BLOQUEO, [{ id: 2, cargo: '', categoria: 'Calidad' }]);
  assert.equal((await postular()).statusCode, 400);

  bd.preparar(BLOQUEO, ofertaPublicada, [{ id: 8 }], { affectedRows: 1 }, [{ id: 3 }]);
  const repetida = await postular();
  assert.equal(repetida.statusCode, 409);
  assert.match(repetida.cuerpo.error, /Ya existe una postulación tuya/);
});

test('si falla después de guardar el CV revierte la transacción y borra el archivo', async () => {
  const antes = await carpetasCV();
  bd.preparar(BLOQUEO, ofertaPublicada, [], { insertId: 30 }, [], EVALUADORES, { insertId: 40 }, errorMySQL('ER_DUP_ENTRY'));
  const duplicada = await postular();
  assert.equal(duplicada.statusCode, 409);
  assert.ok(bd.eventos.includes('rollback'));
  assert.equal(await carpetasCV(), antes);

  bd.reiniciar();
  bd.fallarRollback = true;
  try {
    bd.preparar(BLOQUEO, ofertaPublicada, [], { insertId: 30 }, [], EVALUADORES, { insertId: 40 }, falloMySQL());
    assert.equal((await postular()).statusCode, 500);
  } finally {
    bd.fallarRollback = false;
  }
  assert.equal(await carpetasCV(), antes);
});

test('si no hay conexión con MySQL responde 500 sin guardar el CV', async () => {
  const antes = await carpetasCV();
  const getConnection = bd.pool.getConnection;
  bd.pool.getConnection = async () => { throw falloMySQL(); };
  try {
    assert.equal((await postular()).statusCode, 500);
  } finally {
    bd.pool.getConnection = getConnection;
  }
  assert.equal(await carpetasCV(), antes);
});

// ---------- Candidatos ----------
const candidato = { nombre: 'Pedro Soto', correo: 'PSOTO@ejemplo.cl', telefono: '912345678', cargo: 'Operador', familiaCargo: 'Operaciones' };

test('lista, crea y actualiza candidatos', async () => {
  bd.preparar([{ id: 1 }]);
  assert.deepEqual((await ejecutar(obtenerCandidatos)).cuerpo, [{ id: 1 }]);

  bd.preparar({ insertId: 9 });
  const creado = await ejecutar(crearCandidato, { body: candidato });
  assert.equal(creado.statusCode, 201);
  assert.equal(bd.consultas[1].params[1], 'psoto@ejemplo.cl');

  bd.preparar({ affectedRows: 1 });
  assert.deepEqual((await ejecutar(actualizarCandidato, { params: { id: '9' }, body: candidato })).cuerpo, { success: true });
  bd.preparar({ affectedRows: 0 });
  assert.equal((await ejecutar(actualizarCandidato, { params: { id: '99' }, body: candidato })).statusCode, 404);
});

test('candidatos: valida datos, avisa correos repetidos y errores de MySQL', async () => {
  for (const controlador of [crearCandidato, actualizarCandidato]) {
    const invalido = await ejecutar(controlador, { params: { id: '1' }, body: { ...candidato, familiaCargo: '' } });
    assert.equal(invalido.statusCode, 400);

    bd.preparar(errorMySQL('ER_DUP_ENTRY'));
    const repetido = await ejecutar(controlador, { params: { id: '1' }, body: candidato });
    assert.equal(repetido.statusCode, 409);
    assert.match(repetido.cuerpo.error, /mismo correo|este correo/);

    bd.preparar(falloMySQL());
    assert.equal((await ejecutar(controlador, { params: { id: '1' }, body: candidato })).statusCode, 500);
  }
  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(obtenerCandidatos)).statusCode, 500);
});

// ---------- Solicitudes ----------
test('el evaluador solo ve sus solicitudes y se puede filtrar por estado', async () => {
  bd.preparar([]);
  await ejecutar(obtenerSolicitudes, { usuario: USUARIOS.analista });
  assert.doesNotMatch(bd.consultas[0].sql, /WHERE/);

  bd.preparar([]);
  await ejecutar(obtenerSolicitudes, { query: { estado: 'En proceso' }, usuario: USUARIOS.juan });
  assert.match(bd.consultas[1].sql, /WHERE s\.estado = \? AND s\.evaluador = \?/);
  assert.deepEqual(bd.consultas[1].params, ['En proceso', 'Juan Pérez']);

  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(obtenerSolicitudes, { usuario: USUARIOS.admin })).statusCode, 500);
});

test('detalle de solicitud: encontrada, inexistente, de otro evaluador y error', async () => {
  const fila = { id: 1, evaluador: 'Juan Pérez', nombreCandidato: 'María González' };
  bd.preparar([fila]);
  assert.deepEqual((await ejecutar(obtenerSolicitud, { params: { id: '1' }, usuario: USUARIOS.juan })).cuerpo, fila);

  bd.preparar([]);
  assert.equal((await ejecutar(obtenerSolicitud, { params: { id: '2' }, usuario: USUARIOS.admin })).statusCode, 404);

  bd.preparar([fila]);
  assert.equal((await ejecutar(obtenerSolicitud, { params: { id: '1' }, usuario: USUARIOS.camila })).statusCode, 403);

  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(obtenerSolicitud, { params: { id: '1' }, usuario: USUARIOS.admin })).statusCode, 500);
});

test('crear solicitud: éxito, campos faltantes, fecha futura, candidato inexistente y error', async () => {
  const solicitud = { candidatoId: 1, cargo: 'Operador', familiaCargo: 'Operaciones', fechaSolicitud: '2026-10-01', evaluador: 'Juan Pérez' };

  bd.preparar({ insertId: 7 });
  const creada = await ejecutar(crearSolicitud, { body: solicitud });
  assert.equal(creada.statusCode, 201);
  assert.equal(bd.consultas[0].params[4], 'Pendiente');
  assert.equal(bd.consultas[0].params[6], null);

  assert.equal((await ejecutar(crearSolicitud, { body: { ...solicitud, evaluador: ' ' } })).statusCode, 400);
  assert.equal((await ejecutar(crearSolicitud, { body: { ...solicitud, fechaSolicitud: '2999-01-01' } })).statusCode, 400);

  bd.preparar(errorMySQL('ER_NO_REFERENCED_ROW_2'));
  const sinCandidato = await ejecutar(crearSolicitud, { body: solicitud });
  assert.equal(sinCandidato.statusCode, 400);
  assert.match(sinCandidato.cuerpo.error, /candidato no existe/);

  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(crearSolicitud, { body: solicitud })).statusCode, 500);
});

// ---------- Flujo de evaluación ----------
test('iniciar evaluación pasa de Pendiente a En proceso solo una vez', async () => {
  const iniciar = (usuario, id = '1') => ejecutar(iniciarEvaluacion, { params: { id }, usuario });

  bd.preparar([{ estado: 'Pendiente', evaluador: 'Juan Pérez' }], { affectedRows: 1 });
  assert.equal((await iniciar(USUARIOS.juan)).statusCode, 200);
  assert.match(bd.consultas[1].sql, /estado = 'Pendiente'/);

  bd.preparar([{ estado: 'Finalizada', evaluador: 'Juan Pérez' }], { affectedRows: 0 });
  const yaCerrada = await iniciar(USUARIOS.admin);
  assert.equal(yaCerrada.statusCode, 409);
  assert.match(yaCerrada.cuerpo.error, /Finalizada/);

  bd.preparar([]);
  assert.equal((await iniciar(USUARIOS.admin, '99')).statusCode, 404);

  bd.preparar([{ estado: 'Pendiente', evaluador: 'Juan Pérez' }]);
  assert.equal((await iniciar(USUARIOS.camila)).statusCode, 403);

  bd.preparar(falloMySQL());
  assert.equal((await iniciar(USUARIOS.admin)).statusCode, 500);
});

test('evaluar solicitud guarda el resultado con observaciones', async () => {
  bd.preparar([{ fechaSolicitud: '2026-10-20', evaluador: 'Juan Pérez' }], { affectedRows: 1 });
  const res = await ejecutar(evaluarSolicitud, {
    params: { id: '1' },
    usuario: USUARIOS.juan,
    body: { estado: 'Finalizada', fechaEvaluacion: '2026-10-25', observaciones: ' Apto ' },
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(bd.consultas[1].params, ['Finalizada', '2026-10-25', 'Apto', null, '1']);

  bd.preparar([{ fechaSolicitud: '2026-10-20', evaluador: 'Juan Pérez' }], { affectedRows: 1 });
  await ejecutar(evaluarSolicitud, {
    params: { id: '1' },
    usuario: USUARIOS.admin,
    body: { estado: 'En proceso', fechaEvaluacion: '2026-10-21', evaluador: 'Camila Fuentes' },
  });
  assert.equal(bd.consultas[3].params[3], 'Camila Fuentes');
});

test('evaluar solicitud valida estado, fechas, observaciones, permisos y errores', async () => {
  const evaluar = (body, usuario = USUARIOS.admin) => ejecutar(evaluarSolicitud, { params: { id: '1' }, usuario, body });
  const cierre = { estado: 'Rechazada', fechaEvaluacion: '2026-10-25', observaciones: 'No cumple' };

  assert.equal((await evaluar({ ...cierre, estado: 'Aprobada' })).statusCode, 400);
  assert.equal((await evaluar({ ...cierre, fechaEvaluacion: '' })).statusCode, 400);
  assert.equal((await evaluar({ ...cierre, observaciones: '  ' })).statusCode, 400);
  assert.equal((await evaluar({ ...cierre, fechaEvaluacion: '2999-01-01' })).statusCode, 400);
  assert.equal(bd.consultas.length, 0);

  bd.preparar([]);
  assert.equal((await evaluar(cierre)).statusCode, 404);

  bd.preparar([{ fechaSolicitud: '2026-10-20', evaluador: 'Juan Pérez' }]);
  assert.equal((await evaluar(cierre, USUARIOS.camila)).statusCode, 403);

  bd.preparar([{ fechaSolicitud: '2026-10-30', evaluador: 'Juan Pérez' }]);
  const anterior = await evaluar(cierre);
  assert.equal(anterior.statusCode, 400);
  assert.match(anterior.cuerpo.error, /anterior a la solicitud/);

  bd.preparar(falloMySQL());
  assert.equal((await evaluar(cierre)).statusCode, 500);
});

// ---------- Dashboard y reset ----------
test('las estadísticas convierten los totales de MySQL a números', async () => {
  bd.preparar([{ pendientes: '2', enProceso: '1', finalizadas: null, rechazadas: '0', total: '3' }], [{ total: 4 }]);
  assert.deepEqual((await ejecutar(obtenerEstadisticas)).cuerpo, {
    candidatos: 4, pendientes: 2, enProceso: 1, finalizadas: 0, rechazadas: 0, total: 3,
  });

  // Con la tabla vacía SUM devuelve NULL
  bd.preparar([{ pendientes: null, enProceso: null, finalizadas: null, rechazadas: null, total: null }], [{ total: 0 }]);
  assert.equal((await ejecutar(obtenerEstadisticas)).cuerpo.total, 0);

  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(obtenerEstadisticas)).statusCode, 500);
});

test('resetear datos repone usuarios, ofertas y registros de prueba en una transacción', async (t) => {
  t.mock.method(console, 'log', () => {});
  let id = 0;
  bd.porDefecto = () => ({ insertId: ++id, affectedRows: 1 });
  const res = await ejecutar(resetearDatos);
  assert.equal(res.statusCode, 200);
  assert.ok(bd.consultas.some(({ sql }) => /DELETE FROM usuarios/.test(sql)));
  assert.ok(bd.consultas.some(({ sql }) => /DELETE FROM solicitudes/.test(sql)));
  assert.ok(bd.eventos.includes('commit'));

  bd.reiniciar();
  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(resetearDatos)).statusCode, 500);
});
