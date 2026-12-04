import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { procesarCV } from '../middlewares/subidaCV.js';

process.env.JWT_SECRET = 'secreto-prueba-rutas-ofertas';

const { default: apiRouter } = await import('../routes/api.js');
const app = express();
app.use(express.json());
app.use('/api', apiRouter);
app.post('/prueba-cv', procesarCV, (req, res) =>
  res.status(201).json({ nombre: req.file?.originalname, tamano: req.file?.size })
);

let servidor;
let baseURL;

test.before(async () => {
  servidor = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => servidor.once('listening', resolve));
  baseURL = `http://127.0.0.1:${servidor.address().port}/api`;
});

test.after(async () => {
  await new Promise((resolve, reject) => {
    servidor.close((error) => (error ? reject(error) : resolve()));
  });
});

test('exige JWT para consultar la administración de ofertas', async () => {
  const respuesta = await fetch(`${baseURL}/ofertas`);
  assert.equal(respuesta.status, 401);
  const respuestaCV = await fetch(`${baseURL}/solicitudes/1/cv`);
  assert.equal(respuestaCV.status, 401);
});

const rolesDeRuta = (ruta, metodo) => {
  const capa = apiRouter.stack.find((elemento) => elemento.route?.path === ruta && elemento.route.methods[metodo]);
  return capa?.route.stack.find((middleware) => middleware.handle.rolesPermitidos)?.handle.rolesPermitidos;
};

test('Jefatura gestiona ofertas y el Analista solo las consulta', () => {
  assert.deepEqual(rolesDeRuta('/ofertas', 'get'), ['Jefatura', 'Analista']);
  assert.deepEqual(rolesDeRuta('/ofertas', 'post'), ['Jefatura']);
});

test('Jefatura y Analista pueden descargar CV; Evaluador requiere su solicitud asignada', () => {
  assert.deepEqual(rolesDeRuta('/solicitudes/:id/cv', 'get'), ['Jefatura', 'Analista', 'Evaluador']);
});

test('solo Jefatura gestiona registros y solo Evaluador inicia o registra evaluaciones', () => {
  assert.deepEqual(rolesDeRuta('/candidatos', 'get'), ['Jefatura', 'Analista', 'Evaluador']);
  assert.deepEqual(rolesDeRuta('/candidatos', 'post'), ['Jefatura']);
  assert.deepEqual(rolesDeRuta('/solicitudes', 'post'), ['Jefatura']);
  assert.deepEqual(rolesDeRuta('/solicitudes/:id/iniciar', 'patch'), ['Evaluador']);
  assert.deepEqual(rolesDeRuta('/solicitudes/:id/evaluar', 'patch'), ['Evaluador']);
  assert.deepEqual(rolesDeRuta('/usuarios', 'get'), ['Administrador']);
  assert.deepEqual(rolesDeRuta('/usuarios/:id', 'delete'), ['Administrador']);
  assert.deepEqual(rolesDeRuta('/estadisticas', 'get'), ['Jefatura', 'Analista', 'Evaluador']);
});

test('mantiene el endpoint de postulación público y valida el formulario', async () => {
  const respuesta = await fetch(`${baseURL}/postulaciones`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(respuesta.status, 400);
  assert.match((await respuesta.json()).error, /obligatorios/);
});

test('acepta un CV permitido y rechaza otros tipos de archivo', async () => {
  const pdf = new FormData();
  pdf.append('cv', new Blob(['%PDF-1.7'], { type: 'application/pdf' }), 'cv-prueba.pdf');
  const aceptado = await fetch(`${baseURL.replace('/api', '')}/prueba-cv`, {
    method: 'POST',
    body: pdf,
  });
  assert.equal(aceptado.status, 201);
  assert.deepEqual(await aceptado.json(), { nombre: 'cv-prueba.pdf', tamano: 8 });

  const texto = new FormData();
  texto.append('cv', new Blob(['no es CV'], { type: 'text/plain' }), 'cv.txt');
  const rechazado = await fetch(`${baseURL.replace('/api', '')}/prueba-cv`, {
    method: 'POST',
    body: texto,
  });
  assert.equal(rechazado.status, 400);

  const demasiadoGrande = new FormData();
  demasiadoGrande.append(
    'cv',
    new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'application/pdf' }),
    'cv-grande.pdf'
  );
  const limitado = await fetch(`${baseURL.replace('/api', '')}/prueba-cv`, {
    method: 'POST',
    body: demasiadoGrande,
  });
  assert.equal(limitado.status, 400);
  assert.match((await limitado.json()).error, /5 MB/);
});
