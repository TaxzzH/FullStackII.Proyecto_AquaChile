import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const directorioTemporal = await mkdtemp(path.join(os.tmpdir(), 'aquachile-cv-test-'));
process.env.UPLOADS_DIR = directorioTemporal;

const { eliminarCV, guardarCV, obtenerRutaCV } = await import('../services/archivoCV.js');
const { validarContenidoCV } = await import('../middlewares/subidaCV.js');

test('guarda y elimina el CV en una carpeta privada con nombre único', async () => {
  const contenido = Buffer.from('%PDF-1.4 prueba');
  const guardado = await guardarCV({
    archivo: { originalname: 'cv.pdf', buffer: contenido },
    nombrePostulante: 'María González',
  });
  const ruta = obtenerRutaCV(guardado.rutaRelativa);

  assert.match(guardado.carpetaUnica, /^Maria-Gonzalez-/);
  assert.deepEqual(await readFile(ruta), contenido);

  await eliminarCV(guardado.carpetaUnica);
  await assert.rejects(access(ruta));
});

test('rechaza rutas de archivo fuera del directorio privado', () => {
  assert.throws(() => obtenerRutaCV('../fuera.pdf'), /fuera del almacenamiento privado/);
});

test('valida la firma del contenido de los archivos permitidos', () => {
  assert.equal(
    validarContenidoCV({ mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7') }),
    true
  );
  assert.equal(
    validarContenidoCV({ mimetype: 'application/pdf', buffer: Buffer.from('no es un PDF') }),
    false
  );
  assert.equal(
    validarContenidoCV({ mimetype: 'text/plain', buffer: Buffer.from('%PDF-1.7') }),
    false
  );
});

test('valida la firma de DOC y DOCX y rechaza archivos sin contenido', () => {
  const doc = Buffer.from('D0CF11E0A1B11AE1', 'hex');
  const docx = Buffer.from('504B0304', 'hex');
  const tipoDocx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  assert.equal(validarContenidoCV({ mimetype: 'application/msword', buffer: doc }), true);
  assert.equal(validarContenidoCV({ mimetype: 'application/msword', buffer: docx }), false);
  assert.equal(validarContenidoCV({ mimetype: tipoDocx, buffer: docx }), true);
  assert.equal(validarContenidoCV({ mimetype: tipoDocx, buffer: Buffer.from('%PDF-') }), false);
  assert.equal(validarContenidoCV({ mimetype: 'application/pdf' }), false);
  assert.equal(validarContenidoCV(undefined), false);
});

test('rechaza rutas vacías o que no son texto', () => {
  assert.throws(() => obtenerRutaCV(''), /no es válida/);
  assert.throws(() => obtenerRutaCV(null), /no es válida/);
});

test.after(async () => {
  await rm(directorioTemporal, { recursive: true, force: true });
});
