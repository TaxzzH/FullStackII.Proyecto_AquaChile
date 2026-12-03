import { crearBDFalsa, ejecutar, USUARIOS } from './apoyo/entorno.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { login, perfil } from '../controllers/authController.js';
import { descargarCV } from '../controllers/archivoController.js';
import { ADVERTENCIA_IA, sugerirGuiaEntrevista } from '../controllers/iaController.js';
import { autenticarJWT, requerirRol } from '../middlewares/authMiddleware.js';
import { guardarCV } from '../services/archivoCV.js';

const bd = crearBDFalsa();
await bd.inicializar();

test.beforeEach((t) => {
  bd.reiniciar();
  t.mock.method(console, 'error', () => {});
});

// ---------- Login con JWT ----------
const hash = await bcrypt.hash('AquaChile2026!', 4);
const filaUsuario = { id: 1, nombre: 'Paula Reyes', correo: 'paula@aquachile.cl', passwordHash: hash, rol: 'Administrador', activo: 1 };

test('login correcto entrega un JWT firmado con el rol y los datos públicos del usuario', async () => {
  bd.preparar([filaUsuario]);
  const res = await ejecutar(login, { body: { correo: '  PAULA@aquachile.cl ', password: 'AquaChile2026!' } });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.cuerpo.usuario, { id: 1, nombre: 'Paula Reyes', correo: 'paula@aquachile.cl', rol: 'Administrador' });
  assert.equal(res.cuerpo.usuario.passwordHash, undefined);
  assert.deepEqual(bd.consultas[0].params, ['paula@aquachile.cl']);

  const payload = jwt.verify(res.cuerpo.token, process.env.JWT_SECRET);
  assert.equal(payload.sub, 1);
  assert.equal(payload.rol, 'Administrador');
  assert.equal(payload.exp - payload.iat, 8 * 60 * 60);
});

test('login rechaza datos faltantes, usuarios inexistentes, contraseñas erróneas y cuentas desactivadas', async () => {
  const faltante = await ejecutar(login, { body: { correo: 'paula@aquachile.cl' } });
  assert.equal(faltante.statusCode, 400);
  assert.equal((await ejecutar(login, {})).statusCode, 400);

  bd.preparar([]);
  const inexistente = await ejecutar(login, { body: { correo: 'nadie@aquachile.cl', password: 'x' } });
  assert.equal(inexistente.statusCode, 401);

  bd.preparar([filaUsuario]);
  const erronea = await ejecutar(login, { body: { correo: 'paula@aquachile.cl', password: 'otra' } });
  assert.equal(erronea.statusCode, 401);
  assert.equal(erronea.cuerpo.error, inexistente.cuerpo.error); // no revela si el correo existe

  bd.preparar([{ ...filaUsuario, activo: 0 }]);
  const desactivada = await ejecutar(login, { body: { correo: 'paula@aquachile.cl', password: 'AquaChile2026!' } });
  assert.equal(desactivada.statusCode, 403);

  bd.preparar(new Error('MySQL caído'));
  const caida = await ejecutar(login, { body: { correo: 'paula@aquachile.cl', password: 'x' } });
  assert.equal(caida.statusCode, 500);
});

test('perfil devuelve el usuario del token', async () => {
  const res = await ejecutar(perfil, { usuario: USUARIOS.analista });
  assert.deepEqual(res.cuerpo, { usuario: USUARIOS.analista });
});

// ---------- Middlewares de JWT y roles ----------
const pasarPor = (middleware, req) => {
  const res = { status(c) { this.statusCode = c; return this; }, json(b) { this.cuerpo = b; return this; } };
  let siguio = false;
  middleware(req, res, () => { siguio = true; });
  return { siguio, res, req };
};

test('autenticarJWT acepta un token válido y rechaza tokens ausentes, mal formados, ajenos o vencidos', () => {
  const token = jwt.sign({ sub: 2, nombre: 'Sofía Lagos', correo: 'sofia@aquachile.cl', rol: 'Analista' }, process.env.JWT_SECRET);
  const valido = pasarPor(autenticarJWT, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(valido.siguio, true);
  assert.deepEqual(valido.req.usuario, USUARIOS.analista);

  const invalidos = [
    {},
    { authorization: `Basic ${token}` },
    { authorization: 'Bearer' },
    { authorization: `Bearer ${jwt.sign({ sub: 1 }, 'otro-secreto')}` },
    { authorization: `Bearer ${jwt.sign({ sub: 1 }, process.env.JWT_SECRET, { expiresIn: -10 })}` },
  ];
  for (const headers of invalidos) {
    const { siguio, res } = pasarPor(autenticarJWT, { headers });
    assert.equal(siguio, false);
    assert.equal(res.statusCode, 401);
  }
});

test('requerirRol deja pasar solo a los roles permitidos', () => {
  const soloAdmin = requerirRol('Administrador');
  assert.equal(pasarPor(soloAdmin, { usuario: USUARIOS.admin }).siguio, true);

  const jefatura = pasarPor(soloAdmin, { usuario: USUARIOS.jefatura });
  assert.equal(jefatura.res.statusCode, 403);
  assert.match(jefatura.res.cuerpo.error, /Jefatura/);

  assert.equal(pasarPor(soloAdmin, {}).res.statusCode, 401);
});

// ---------- Descarga de CV ----------
const filaCV = (cvRuta, evaluador = 'Juan Pérez') => [{ cvRuta, cvNombreOriginal: 'CV ../María.pdf', cvMimeType: 'application/pdf', evaluador }];

test('descarga el CV con nombre seguro y cabeceras de protección', async () => {
  const contenido = Buffer.from('%PDF-1.4 CV real');
  const { rutaRelativa } = await guardarCV({ archivo: { originalname: 'cv.pdf', buffer: contenido }, nombrePostulante: 'María' });

  bd.preparar(filaCV(rutaRelativa));
  const res = await ejecutar(descargarCV, { params: { id: '1' }, usuario: USUARIOS.analista });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.cuerpo, contenido);
  assert.equal(res.headers['content-type'], 'application/pdf');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  // La barra del nombre original se reemplaza: el nombre descargado no puede apuntar a otra carpeta
  assert.equal(res.headers['content-disposition'], 'attachment; filename="CV .._María.pdf"');
});

test('el evaluador asignado descarga su CV; otro evaluador y Jefatura no', async () => {
  const { rutaRelativa } = await guardarCV({ archivo: { originalname: 'cv.pdf', buffer: Buffer.from('%PDF-') }, nombrePostulante: 'Ana' });

  bd.preparar(filaCV(rutaRelativa));
  assert.equal((await ejecutar(descargarCV, { params: { id: '1' }, usuario: USUARIOS.juan })).statusCode, 200);

  bd.preparar(filaCV(rutaRelativa));
  assert.equal((await ejecutar(descargarCV, { params: { id: '1' }, usuario: USUARIOS.camila })).statusCode, 403);

  assert.equal((await ejecutar(descargarCV, { params: { id: '1' }, usuario: USUARIOS.jefatura })).statusCode, 403);
  assert.equal(bd.consultas.length, 2); // a Jefatura se le niega sin consultar la base de datos
});

test('descarga de CV: 404 sin CV o archivo perdido, 502 si falla el almacenamiento y 500 si falla MySQL', async () => {
  bd.preparar([]);
  assert.equal((await ejecutar(descargarCV, { params: { id: '9' }, usuario: USUARIOS.admin })).statusCode, 404);

  bd.preparar(filaCV(null));
  assert.equal((await ejecutar(descargarCV, { params: { id: '9' }, usuario: USUARIOS.admin })).statusCode, 404);

  bd.preparar(filaCV('carpeta-borrada/cv.pdf'));
  const perdido = await ejecutar(descargarCV, { params: { id: '9' }, usuario: USUARIOS.admin });
  assert.equal(perdido.statusCode, 404);
  assert.match(perdido.cuerpo.error, /no está disponible/);

  bd.preparar(filaCV('../fuera.pdf'));
  assert.equal((await ejecutar(descargarCV, { params: { id: '9' }, usuario: USUARIOS.admin })).statusCode, 502);

  bd.preparar(new Error('MySQL caído'));
  assert.equal((await ejecutar(descargarCV, { params: { id: '9' }, usuario: USUARIOS.admin })).statusCode, 500);
});

// ---------- Asistente de IA ----------
const filaCargo = { id: 1, cargo: 'Operador', familiaCargo: 'Operaciones', evaluador: 'Juan Pérez', cargoOferta: 'Operador de Planta', descripcion: 'Línea de proceso', funciones: 'Operar', requisitos: 'Media completa' };
const guia = {
  resumenCargo: 'Operación en planta.',
  criterios: [{ nombre: 'Seguridad', motivo: 'Opera maquinaria' }],
  preguntas: [{ pregunta: '¿Cómo reportas un riesgo?', criterio: 'Seguridad', queObservar: 'Pasos concretos' }],
  alertas: [],
};
const respuestaGemini = async () => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(guia) }] } }] }),
});

test('el asistente devuelve la guía con advertencia y transparencia, sin datos personales', async (t) => {
  process.env.GEMINI_API_KEY = 'clave-de-prueba';
  t.after(() => { process.env.GEMINI_API_KEY = ''; });
  const llamadaGemini = t.mock.method(globalThis, 'fetch', respuestaGemini);

  bd.preparar([filaCargo]);
  const res = await ejecutar(sugerirGuiaEntrevista, {
    params: { id: '1' },
    usuario: USUARIOS.juan,
    body: { antecedentes: 'Escribir a ana@correo.cl' },
  });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.cuerpo.preguntas, guia.preguntas);
  assert.equal(res.cuerpo.advertencia, ADVERTENCIA_IA);
  assert.equal(res.cuerpo.transparencia.datosEnviados.cargo, 'Operador de Planta');
  assert.deepEqual(res.cuerpo.transparencia.datosEliminados, ['correo']);
  assert.doesNotMatch(llamadaGemini.mock.calls[0].arguments[1].body, /ana@correo|Juan Pérez/);
  assert.doesNotMatch(bd.consultas[0].sql, /nombre|correo|telefono|cvRuta|observaciones/);
});

test('el asistente valida el id, la existencia, el evaluador asignado, las notas y los errores', async () => {
  const pedir = (params, usuario = USUARIOS.analista, body) => ejecutar(sugerirGuiaEntrevista, { params, usuario, body });

  assert.equal((await pedir({ id: 'abc' })).statusCode, 400);

  bd.preparar([]);
  assert.equal((await pedir({ id: '99' })).statusCode, 404);

  bd.preparar([filaCargo]);
  assert.equal((await pedir({ id: '1' }, USUARIOS.camila)).statusCode, 403);

  bd.preparar([filaCargo]);
  assert.equal((await pedir({ id: '1' }, USUARIOS.analista, { antecedentes: 'x'.repeat(1501) })).statusCode, 400);

  bd.preparar([filaCargo]);
  const sinClave = await pedir({ id: '1' });
  assert.equal(sinClave.statusCode, 503);

  bd.preparar(new Error('MySQL caído'));
  assert.equal((await pedir({ id: '1' })).statusCode, 500);
});
