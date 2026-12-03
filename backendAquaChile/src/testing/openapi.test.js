import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { especificacionOpenAPI } from '../docs/openapi.js';
import { montarSwagger } from '../docs/swagger.js';
import apiRouter from '../routes/api.js';

// Rutas reales del router, en formato OpenAPI: "get /api/ofertas/{id}"
const rutasDelRouter = () =>
  apiRouter.stack
    .filter((capa) => capa.route)
    .flatMap((capa) =>
      Object.keys(capa.route.methods).map(
        (metodo) => `${metodo} /api${capa.route.path.replace(/:(\w+)/g, '{$1}')}`
      )
    );

const rutasDocumentadas = () =>
  Object.entries(especificacionOpenAPI.paths).flatMap(([ruta, operaciones]) =>
    Object.keys(operaciones).map((metodo) => `${metodo} ${ruta}`)
  );

// Las rutas que usan autenticarJWT tienen ese middleware en su pila
const rutasProtegidas = () =>
  apiRouter.stack
    .filter((capa) => capa.route?.stack.some((m) => m.name === 'autenticarJWT'))
    .flatMap((capa) =>
      Object.keys(capa.route.methods).map((metodo) => ({
        metodo,
        ruta: `/api${capa.route.path.replace(/:(\w+)/g, '{$1}')}`,
      }))
    );

test('cada endpoint del router está documentado en OpenAPI', () => {
  const documentadas = new Set(rutasDocumentadas());
  const faltantes = rutasDelRouter().filter((ruta) => !documentadas.has(ruta));
  assert.deepEqual(faltantes, [], `Faltan en openapi.js: ${faltantes.join(', ')}`);
});

test('la documentación no describe endpoints que no existen', () => {
  const reales = new Set([...rutasDelRouter(), 'get /api/health']);
  const sobrantes = rutasDocumentadas().filter((ruta) => !reales.has(ruta));
  assert.deepEqual(sobrantes, [], `Rutas documentadas que no existen: ${sobrantes.join(', ')}`);
});

test('las rutas protegidas con JWT exigen bearerAuth y documentan el error 401', () => {
  for (const { metodo, ruta } of rutasProtegidas()) {
    const operacion = especificacionOpenAPI.paths[ruta][metodo];
    assert.deepEqual(operacion.security, [{ bearerAuth: [] }], `${metodo} ${ruta} no declara bearerAuth`);
    assert.ok(operacion.responses[401], `${metodo} ${ruta} no documenta el 401`);
  }
});

test('cada respuesta de error trae un ejemplo con el formato { error }', () => {
  for (const [ruta, operaciones] of Object.entries(especificacionOpenAPI.paths)) {
    for (const [metodo, operacion] of Object.entries(operaciones)) {
      for (const [codigo, respuesta] of Object.entries(operacion.responses)) {
        if (Number(codigo) < 400) continue;
        const ejemplo = respuesta.content?.['application/json']?.example;
        assert.equal(typeof ejemplo?.error, 'string', `${metodo} ${ruta} ${codigo} no tiene ejemplo de error`);
      }
    }
  }
});

test('Swagger UI y el JSON de la especificación quedan publicados', async () => {
  const app = express();
  montarSwagger(app);
  const servidor = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => servidor.once('listening', resolve));
  const base = `http://127.0.0.1:${servidor.address().port}`;

  try {
    const especificacion = await fetch(`${base}/api/openapi.json`);
    assert.equal(especificacion.status, 200);
    assert.equal((await especificacion.json()).openapi, '3.0.3');

    const interfaz = await fetch(`${base}/api-docs/`);
    assert.equal(interfaz.status, 200);
    assert.match(await interfaz.text(), /swagger-ui/i);
  } finally {
    await new Promise((resolve) => servidor.close(resolve));
  }
});
