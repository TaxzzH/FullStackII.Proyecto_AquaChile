import { crearBDFalsa, silenciar } from './apoyo/entorno.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import app, { startServer } from '../app.js';

const bd = crearBDFalsa();
let servidor;
let base;

test.before(async () => {
  servidor = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => servidor.once('listening', resolve));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

test.after(() => new Promise((resolve) => servidor.close(resolve)));

test('importar la app no levanta el servidor ni conecta a MySQL', () => {
  assert.equal(bd.consultas.length, 0);
});

test('health check responde ok', async () => {
  const respuesta = await fetch(`${base}/api/health`);
  assert.equal(respuesta.status, 200);
  assert.equal((await respuesta.json()).status, 'ok');
});

test('las rutas inexistentes responden 404 en JSON', async () => {
  const respuesta = await fetch(`${base}/api/no-existe`, { method: 'DELETE' });
  assert.equal(respuesta.status, 404);
  assert.match((await respuesta.json()).error, /\[DELETE\] \/api\/no-existe no existe/);
});

test('CORS permite el frontend y la cabecera Authorization', async () => {
  const respuesta = await fetch(`${base}/api/ofertas`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST' },
  });
  assert.equal(respuesta.status, 204);
  assert.match(respuesta.headers.get('access-control-allow-headers'), /Authorization/);
  assert.ok(respuesta.headers.get('access-control-allow-origin'));
});

test('startServer inicializa MySQL y luego escucha en el puerto', async (t) => {
  bd.instalarEnMysql();
  bd.porDefecto = (sql) => (/COUNT\(\*\)/.test(sql) ? [{ total: 1 }] : []);
  const escuchar = t.mock.method(app, 'listen', (puerto, alIniciar) => alIniciar());

  await silenciar(startServer);

  assert.equal(escuchar.mock.callCount(), 1);
  assert.ok(bd.consultas.some(({ sql }) => /CREATE TABLE IF NOT EXISTS usuarios/.test(sql)));
});

test('si MySQL no responde, startServer termina el proceso con código 1', async (t) => {
  bd.reiniciar();
  bd.porDefecto = new Error('ECONNREFUSED');
  const salir = t.mock.method(process, 'exit', () => {});
  const escuchar = t.mock.method(app, 'listen', () => {});

  await silenciar(startServer);

  assert.deepEqual(salir.mock.calls[0].arguments, [1]);
  assert.equal(escuchar.mock.callCount(), 0);
});
