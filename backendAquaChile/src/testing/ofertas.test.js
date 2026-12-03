import { crearBDFalsa, ejecutar, USUARIOS } from './apoyo/entorno.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  actualizarOferta,
  crearOferta,
  eliminarOferta,
  listarOfertas,
  listarOfertasPublicadas,
  obtenerOferta,
  obtenerOfertaPublicada,
  validarOferta,
} from '../controllers/ofertaController.js';

const bd = crearBDFalsa();
await bd.inicializar();

test.beforeEach((t) => {
  bd.reiniciar();
  t.mock.method(console, 'error', () => {});
});

const oferta = {
  cargo: ' Operador de Planta ',
  categoria: 'Operaciones',
  ubicacion: 'Puerto Montt',
  modalidad: 'Presencial',
  fechaPublicacion: '2026-10-15',
  cupos: '4',
  descripcion: 'Descripción',
  funciones: 'Funciones',
  requisitos: 'Requisitos',
  beneficios: 'Beneficios',
  sueldo: '$750.000',
  publicada: 'true',
};
const falloMySQL = () => new Error('MySQL caído');

test('validarOferta revisa campos obligatorios, límites y estado de publicación', () => {
  assert.equal(validarOferta(oferta), null);
  assert.match(validarOferta({ ...oferta, descripcion: '   ' }), /"descripcion" es obligatorio/);
  assert.match(validarOferta({ ...oferta, fechaPublicacion: '15-10-2026' }), /AAAA-MM-DD/);
  assert.match(validarOferta({ ...oferta, cupos: '2.5' }), /cupos/);
  assert.match(validarOferta({ ...oferta, publicada: 'quizás' }), /verdadero o falso/);
  assert.equal(validarOferta({ ...oferta, publicada: undefined }), null);
});

test('el portal público lista solo ofertas publicadas, con búsqueda y filtro por categoría', async () => {
  bd.preparar([{ id: 1 }]);
  const todas = await ejecutar(listarOfertasPublicadas);
  assert.deepEqual(todas.cuerpo, [{ id: 1 }]);
  assert.match(bd.consultas[0].sql, /WHERE publicada = TRUE ORDER BY/);

  bd.preparar([]);
  await ejecutar(listarOfertasPublicadas, { query: { q: ' planta ', categoria: 'Operaciones' } });
  assert.match(bd.consultas[1].sql, /cargo LIKE \? OR categoria LIKE \? OR ubicacion LIKE \?\) AND categoria = \?/);
  assert.deepEqual(bd.consultas[1].params, ['%planta%', '%planta%', '%planta%', 'Operaciones']);

  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(listarOfertasPublicadas)).statusCode, 500);
});

test('el detalle público valida el id y no muestra ofertas despublicadas', async () => {
  assert.equal((await ejecutar(obtenerOfertaPublicada, { params: { id: '0' } })).statusCode, 400);

  bd.preparar([{ id: 2, cargo: 'Analista' }]);
  const encontrada = await ejecutar(obtenerOfertaPublicada, { params: { id: '2' } });
  assert.deepEqual(encontrada.cuerpo, { id: 2, cargo: 'Analista' });
  assert.match(bd.consultas[0].sql, /publicada = TRUE/);

  bd.preparar([]);
  assert.equal((await ejecutar(obtenerOfertaPublicada, { params: { id: '3' } })).statusCode, 404);

  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(obtenerOfertaPublicada, { params: { id: '3' } })).statusCode, 500);
});

test('la administración lista todas las ofertas y consulta cualquiera por id', async () => {
  bd.preparar([{ id: 1, publicada: 0 }]);
  assert.deepEqual((await ejecutar(listarOfertas)).cuerpo, [{ id: 1, publicada: 0 }]);
  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(listarOfertas)).statusCode, 500);

  assert.equal((await ejecutar(obtenerOferta, { params: { id: 'x' } })).statusCode, 400);
  bd.preparar([{ id: 1 }]);
  assert.deepEqual((await ejecutar(obtenerOferta, { params: { id: '1' } })).cuerpo, { id: 1 });
  bd.preparar([]);
  assert.equal((await ejecutar(obtenerOferta, { params: { id: '1' } })).statusCode, 404);
  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(obtenerOferta, { params: { id: '1' } })).statusCode, 500);
});

test('crear oferta guarda los datos limpios y quién la creó', async () => {
  bd.preparar({ insertId: 12 });
  const res = await ejecutar(crearOferta, { body: oferta, usuario: USUARIOS.analista });

  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.cuerpo, { success: true, id: 12 });
  const params = bd.consultas[0].params;
  assert.equal(params[0], 'Operador de Planta');
  assert.equal(params[5], 4);
  assert.equal(params[11], true);
  assert.equal(params[12], USUARIOS.analista.id);

  assert.equal((await ejecutar(crearOferta, { body: { ...oferta, modalidad: 'Mixta' }, usuario: USUARIOS.admin })).statusCode, 400);
  assert.equal((await ejecutar(crearOferta, { usuario: USUARIOS.admin })).statusCode, 400);
  bd.preparar(falloMySQL());
  assert.equal((await ejecutar(crearOferta, { body: oferta, usuario: USUARIOS.admin })).statusCode, 500);
});

test('actualizar oferta: éxito, sin cambios, inexistente y errores', async () => {
  const actualizar = (id, body = oferta) => ejecutar(actualizarOferta, { params: { id }, body });

  bd.preparar({ affectedRows: 1 });
  assert.deepEqual((await actualizar('5')).cuerpo, { success: true });
  assert.equal(bd.consultas[0].params.at(-1), '5');

  // MySQL informa 0 filas si los datos no cambiaron: se confirma que exista
  bd.preparar({ affectedRows: 0 }, [{ id: 5 }]);
  assert.equal((await actualizar('5')).statusCode, 200);

  bd.preparar({ affectedRows: 0 }, []);
  assert.equal((await actualizar('6')).statusCode, 404);

  assert.equal((await actualizar('-1')).statusCode, 400);
  assert.equal((await actualizar('5', { ...oferta, cargo: '' })).statusCode, 400);

  bd.preparar(falloMySQL());
  assert.equal((await actualizar('5')).statusCode, 500);
});

test('eliminar oferta usa una transacción y protege las que tienen postulaciones', async () => {
  const eliminar = (id) => ejecutar(eliminarOferta, { params: { id } });

  bd.preparar([{ id: 1 }], [{ total: 0 }], { affectedRows: 1 });
  assert.deepEqual((await eliminar('1')).cuerpo, { success: true });
  assert.deepEqual(bd.eventos, ['beginTransaction', 'commit', 'release']);

  bd.reiniciar();
  bd.preparar([{ id: 1 }], [{ total: 2 }]);
  const conPostulaciones = await eliminar('1');
  assert.equal(conPostulaciones.statusCode, 409);
  assert.match(conPostulaciones.cuerpo.error, /Despublícala/);
  assert.deepEqual(bd.eventos, ['beginTransaction', 'rollback', 'release']);

  bd.preparar([]);
  assert.equal((await eliminar('7')).statusCode, 404);

  assert.equal((await eliminar('abc')).statusCode, 400);
});

test('si eliminar falla revierte la transacción, aunque el rollback también falle', async () => {
  bd.preparar(new Error('deadlock'));
  assert.equal((await ejecutar(eliminarOferta, { params: { id: '1' } })).statusCode, 500);
  assert.deepEqual(bd.eventos, ['beginTransaction', 'rollback', 'release']);

  bd.reiniciar();
  bd.fallarRollback = true;
  try {
    bd.preparar(new Error('deadlock'));
    assert.equal((await ejecutar(eliminarOferta, { params: { id: '1' } })).statusCode, 500);
  } finally {
    bd.fallarRollback = false;
  }

  // Si ni siquiera hay conexión, no intenta revertir nada
  const getConnection = bd.pool.getConnection;
  bd.pool.getConnection = async () => { throw new Error('sin conexiones'); };
  try {
    bd.reiniciar();
    assert.equal((await ejecutar(eliminarOferta, { params: { id: '1' } })).statusCode, 500);
    assert.deepEqual(bd.eventos, []);
  } finally {
    bd.pool.getConnection = getConnection;
  }
});
