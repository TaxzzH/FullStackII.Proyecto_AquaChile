import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Las pruebas nunca llaman a Google: fetch se reemplaza por respuestas simuladas
const directorioTemporal = await mkdtemp(path.join(os.tmpdir(), 'aquachile-drive-test-'));
process.env.UPLOADS_DIR = directorioTemporal;

const drive = await import('../services/googleDrive.js');
const { eliminarCV, guardarCV, leerCV } = await import('../services/archivoCV.js');

const CREDENCIALES = {
  GOOGLE_DRIVE_CLIENT_ID: 'cliente-prueba',
  GOOGLE_DRIVE_CLIENT_SECRET: 'secreto-prueba',
  GOOGLE_DRIVE_REFRESH_TOKEN: 'refresh-prueba',
};

const configurarDrive = () => Object.assign(process.env, CREDENCIALES);
const quitarDrive = () => {
  for (const clave of [...Object.keys(CREDENCIALES), 'GOOGLE_DRIVE_CARPETA_ID']) delete process.env[clave];
};

const respuesta = (cuerpo, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => cuerpo,
  arrayBuffer: async () => Buffer.from(String(cuerpo)),
});

// Simula Google: responde según la URL y el método, y registra cada llamada
const simularGoogle = (rutas) => {
  const llamadas = [];
  drive.establecerFetchDrive(async (url, opciones = {}) => {
    llamadas.push({ url, ...opciones });
    const metodo = opciones.method ?? 'GET';
    const ruta = rutas.find(([m, patron]) => m === metodo && patron.test(url));
    if (!ruta) throw new Error(`Llamada no esperada: ${metodo} ${url}`);
    return ruta[2](url, opciones);
  });
  return llamadas;
};

const TOKEN_OK = ['POST', /oauth2\.googleapis\.com\/token/, () => respuesta({ access_token: 'ya29.prueba', expires_in: 3599 })];

test.afterEach(quitarDrive);
test.after(() => rm(directorioTemporal, { recursive: true, force: true }));

test('sin credenciales el CV se guarda en disco local', async () => {
  quitarDrive();
  assert.equal(drive.driveConfigurado(), false);

  const guardado = await guardarCV({
    archivo: { originalname: 'cv.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-local') },
    nombrePostulante: 'Ana Pérez',
  });
  assert.doesNotMatch(guardado.rutaRelativa, /^drive:/);
  assert.equal(String(await leerCV(guardado.rutaRelativa)), '%PDF-local');

  await eliminarCV(guardado.carpetaUnica);
  await assert.rejects(leerCV(guardado.rutaRelativa), (error) => error.noEncontrado === true);
});

test('con credenciales crea la carpeta raíz, la carpeta del postulante y sube el CV', async () => {
  configurarDrive();
  const llamadas = simularGoogle([
    TOKEN_OK,
    ['GET', /drive\/v3\/files\?q=/, () => respuesta({ files: [] })],
    ['POST', /drive\/v3\/files\?fields/, (_url, op) => respuesta({ id: JSON.parse(op.body).parents ? 'carpeta-postulante' : 'carpeta-raiz' })],
    ['POST', /upload\/drive\/v3\/files/, () => respuesta({ id: 'archivo-cv' })],
  ]);

  const guardado = await guardarCV({
    archivo: { originalname: 'CV Final.PDF', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-drive') },
    nombrePostulante: 'María González',
  });

  assert.deepEqual(guardado, { carpetaUnica: 'drive:carpeta-postulante', rutaRelativa: 'drive:archivo-cv' });

  // El refresh token se cambia una sola vez por un token de acceso
  const token = llamadas[0];
  assert.match(String(token.body), /grant_type=refresh_token/);
  assert.match(String(token.body), /refresh_token=refresh-prueba/);

  // Carpeta raíz creada en la raíz de Drive; carpeta del postulante dentro de ella
  const carpetas = llamadas.filter((l) => l.method === 'POST' && /drive\/v3\/files\?fields/.test(l.url)).map((l) => JSON.parse(l.body));
  assert.equal(carpetas[0].name, drive.NOMBRE_CARPETA_RAIZ);
  assert.equal(carpetas[0].parents, undefined);
  assert.match(carpetas[1].name, /^Maria-Gonzalez-[0-9a-f-]{36}$/);
  assert.deepEqual(carpetas[1].parents, ['carpeta-raiz']);

  // Subida multipart con metadatos (nombre y carpeta) y el contenido del archivo
  const subida = llamadas.find((l) => /upload/.test(l.url));
  assert.equal(subida.headers.Authorization, 'Bearer ya29.prueba');
  assert.match(subida.headers['Content-Type'], /^multipart\/related; boundary=/);
  const cuerpo = subida.body.toString();
  assert.match(cuerpo, /"parents":\["carpeta-postulante"\]/);
  assert.match(cuerpo, /"name":"[0-9a-f-]{36}\.pdf"/);
  assert.match(cuerpo, /Content-Type: application\/pdf\r\n\r\n%PDF-drive\r\n/);
  assert.equal(llamadas.filter((l) => /oauth2/.test(l.url)).length, 1);
});

test('reutiliza la carpeta raíz existente o la indicada en GOOGLE_DRIVE_CARPETA_ID', async () => {
  configurarDrive();
  let llamadas = simularGoogle([
    TOKEN_OK,
    ['GET', /drive\/v3\/files\?q=/, () => respuesta({ files: [{ id: 'raiz-existente' }] })],
    ['POST', /drive\/v3\/files\?fields/, () => respuesta({ id: 'carpeta-1' })],
    ['POST', /upload/, () => respuesta({ id: 'archivo-1' })],
  ]);
  await drive.guardarCVEnDrive({ nombreCarpeta: 'a', nombreArchivo: 'a.pdf', tipo: 'application/pdf', contenido: Buffer.from('x') });
  assert.deepEqual(JSON.parse(llamadas.find((l) => /\?fields/.test(l.url)).body).parents, ['raiz-existente']);

  process.env.GOOGLE_DRIVE_CARPETA_ID = 'raiz-configurada';
  llamadas = simularGoogle([
    TOKEN_OK,
    ['POST', /drive\/v3\/files\?fields/, () => respuesta({ id: 'carpeta-2' })],
    ['POST', /upload/, () => respuesta({ id: 'archivo-2' })],
  ]);
  await drive.guardarCVEnDrive({ nombreCarpeta: 'b', nombreArchivo: 'b.pdf', tipo: 'application/pdf', contenido: Buffer.from('y') });
  assert.equal(llamadas.some((l) => /\?q=/.test(l.url)), false);
  assert.deepEqual(JSON.parse(llamadas.find((l) => /\?fields/.test(l.url)).body).parents, ['raiz-configurada']);
});

test('si la subida falla borra la carpeta creada y avisa el error', async () => {
  configurarDrive();
  process.env.GOOGLE_DRIVE_CARPETA_ID = 'raiz';
  const llamadas = simularGoogle([
    TOKEN_OK,
    ['POST', /drive\/v3\/files\?fields/, () => respuesta({ id: 'carpeta-huerfana' })],
    ['POST', /upload/, () => respuesta({ error: { message: 'Quota exceeded' } }, 403)],
    ['DELETE', /files\/carpeta-huerfana$/, () => respuesta(null, 204)],
  ]);

  await assert.rejects(
    drive.guardarCVEnDrive({ nombreCarpeta: 'c', nombreArchivo: 'c.pdf', tipo: 'application/pdf', contenido: Buffer.from('z') }),
    (error) => error instanceof drive.ErrorDrive && /subir el CV \(403\): Quota exceeded/.test(error.message)
  );
  assert.equal(llamadas.at(-1).method, 'DELETE');
});

test('descarga y elimina CV guardados en Drive', async () => {
  configurarDrive();
  const llamadas = simularGoogle([
    TOKEN_OK,
    ['GET', /files\/archivo-cv\?alt=media$/, () => respuesta('%PDF-desde-drive')],
    ['GET', /files\/no-existe\?alt=media$/, () => respuesta({ error: { message: 'File not found' } }, 404)],
    ['DELETE', /files\/carpeta-1$/, () => respuesta(null, 204)],
    ['DELETE', /files\/ya-borrada$/, () => respuesta(null, 404)],
  ]);

  assert.equal(String(await leerCV('drive:archivo-cv')), '%PDF-desde-drive');
  await assert.rejects(leerCV('drive:no-existe'), (error) => error.noEncontrado === true);

  await eliminarCV('drive:carpeta-1');
  await eliminarCV('drive:ya-borrada'); // borrar algo que ya no existe no es un error
  assert.equal(llamadas.filter((l) => l.method === 'DELETE').length, 2);
});

test('informa cuando Google rechaza el refresh token', async () => {
  configurarDrive();
  simularGoogle([['POST', /oauth2/, () => respuesta({ error: 'invalid_grant' }, 400)]]);
  await assert.rejects(leerCV('drive:archivo'), /renovar el acceso \(400\): invalid_grant/);
});
