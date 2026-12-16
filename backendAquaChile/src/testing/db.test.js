import { crearBDFalsa, silenciar } from './apoyo/entorno.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { getPool, initDB, restaurarDatosIniciales, sembrarDatosIniciales } from '../config/db.js';

const bd = crearBDFalsa();

const contar = (patron) => bd.consultas.filter(({ sql }) => patron.test(sql)).length;
const conTablasVacias = () => {
  let id = 0;
  bd.porDefecto = (sql) => (/COUNT\(\*\)/.test(sql) ? [{ total: 0 }] : { insertId: ++id, affectedRows: 1 });
};

test('getPool avisa si la base de datos no se ha inicializado', () => {
  assert.throws(getPool, /no ha sido inicializada/);
});

test('con tablas vacías crea la base, las 6 tablas y siembra usuarios, ofertas y candidatos', async () => {
  bd.instalarEnMysql();
  conTablasVacias();

  await silenciar(initDB);

  assert.match(bd.consultas[0].sql, /CREATE DATABASE IF NOT EXISTS/);
  assert.deepEqual(bd.eventos, ['end']);
  for (const tabla of ['usuarios', 'ofertas', 'candidatos', 'solicitudes', 'postulaciones', 'reservas']) {
    assert.equal(contar(new RegExp(`CREATE TABLE IF NOT EXISTS ${tabla}\\b`)), 1, tabla);
  }
  assert.equal(contar(/INSERT IGNORE INTO usuarios/), 6);
  assert.equal(contar(/INSERT INTO ofertas/), 3);
  assert.equal(contar(/INSERT INTO candidatos/), 4);
  assert.equal(contar(/INSERT INTO solicitudes/), 4);
  assert.equal(getPool(), bd.pool);

  // Las contraseñas se guardan cifradas con bcrypt, nunca en texto plano
  const usuario = bd.consultas.find(({ sql }) => /INSERT IGNORE INTO usuarios/.test(sql));
  assert.equal(usuario.params[2], 'paula@aquachile.cl');
  assert.notEqual(usuario.params[3], 'AquaChile2026!');
  assert.equal(await bcrypt.compare('AquaChile2026!', usuario.params[3]), true);
});

test('si las tablas ya tienen datos no vuelve a sembrar', async () => {
  bd.reiniciar();
  bd.porDefecto = (sql) => (/COUNT\(\*\)/.test(sql) ? [{ total: 3 }] : []);

  await silenciar(initDB);

  assert.equal(contar(/INSERT/), 0);
});

test('si no puede crear la base de datos sigue y se conecta directo', async (t) => {
  bd.reiniciar();
  bd.porDefecto = (sql) => (/COUNT\(\*\)/.test(sql) ? [{ total: 1 }] : []);
  const mysql = (await import('mysql2/promise')).default;
  t.mock.method(mysql, 'createConnection', async () => {
    throw new Error('sin permiso para CREATE DATABASE');
  });

  await silenciar(initDB);

  assert.equal(contar(/CREATE DATABASE/), 0);
  assert.equal(contar(/CREATE TABLE/), 6);
});

test('propaga el error si MySQL falla al crear las tablas', async () => {
  bd.reiniciar();
  bd.preparar(new Error('Access denied'));
  bd.porDefecto = new Error('Access denied');

  await assert.rejects(silenciar(initDB), /Access denied/);
});

test('sembrarDatosIniciales limpia las tablas y crea solicitudes en distintos estados', async () => {
  bd.reiniciar();
  conTablasVacias();

  await silenciar(sembrarDatosIniciales);

  assert.match(bd.consultas[0].sql, /DELETE FROM postulaciones/);
  const estados = bd.consultas.filter(({ sql }) => /INSERT INTO solicitudes/.test(sql)).map(({ params }) => params[5]);
  assert.deepEqual(estados, ['Pendiente', 'Pendiente', 'En proceso', 'Finalizada']);
});

test('restaurarDatosIniciales repone usuarios, ofertas y datos en una sola transacción', async () => {
  bd.reiniciar();
  conTablasVacias();

  await silenciar(restaurarDatosIniciales);

  assert.match(bd.consultas[0].sql, /DELETE FROM ofertas/);
  assert.match(bd.consultas[1].sql, /DELETE FROM usuarios/);
  assert.equal(contar(/INSERT IGNORE INTO usuarios/), 6);
  assert.equal(contar(/INSERT INTO ofertas/), 3);
  assert.deepEqual(bd.eventos, ['beginTransaction', 'commit', 'release']);
});

test('si restaurar falla revierte todo, aunque el rollback también falle', async () => {
  bd.reiniciar();
  bd.preparar(new Error('tabla bloqueada'));
  await assert.rejects(silenciar(restaurarDatosIniciales), /tabla bloqueada/);
  assert.deepEqual(bd.eventos, ['beginTransaction', 'rollback', 'release']);

  bd.reiniciar();
  bd.fallarRollback = true;
  try {
    bd.preparar(new Error('tabla bloqueada'));
    await assert.rejects(silenciar(restaurarDatosIniciales), /tabla bloqueada/);
  } finally {
    bd.fallarRollback = false;
  }
});
