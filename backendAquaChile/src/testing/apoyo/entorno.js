// Apoyo para las pruebas: base de datos falsa en memoria y ejecución directa de controladores.
// Debe importarse ANTES que cualquier archivo de src/ (los imports se evalúan en orden).
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mock } from 'node:test';
import mysql from 'mysql2/promise';

// db.js carga el .env real con dotenv, que no pisa variables ya definidas.
// Así las pruebas nunca usan MySQL, Google Drive ni Gemini de verdad.
for (const clave of [
  'GOOGLE_DRIVE_CLIENT_ID',
  'GOOGLE_DRIVE_CLIENT_SECRET',
  'GOOGLE_DRIVE_REFRESH_TOKEN',
  'GOOGLE_DRIVE_CARPETA_ID',
  'GOOGLE_CALENDAR_CLIENT_ID',
  'GOOGLE_CALENDAR_CLIENT_SECRET',
  'GOOGLE_CALENDAR_REFRESH_TOKEN',
  'GOOGLE_CALENDAR_ID',
  'CALENDAR_DOMINIOS_FICTICIOS',
  'GEMINI_API_KEY',
  'RESEND_API_KEY',
  'CORREO_PROYECTO',
  'RESEND_FROM',
]) {
  process.env[clave] = '';
}
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.UPLOADS_DIR = mkdtempSync(path.join(os.tmpdir(), 'aquachile-pruebas-'));

/**
 * Base de datos falsa. Cada consulta toma la siguiente respuesta preparada con `preparar`, en orden.
 * Una respuesta puede ser: filas (arreglo), un resultado ({ insertId, affectedRows }), un Error
 * (se lanza) o una función (sql, params) => respuesta. Sin respuestas preparadas usa `porDefecto`.
 */
export const crearBDFalsa = () => {
  const bd = {
    consultas: [],
    eventos: [],
    cola: [],
    porDefecto: () => [],
    preparar(...respuestas) {
      bd.cola.push(...respuestas);
    },
    reiniciar() {
      bd.consultas = [];
      bd.eventos = [];
      bd.cola = [];
      bd.porDefecto = () => [];
    },
  };

  const query = async (sql, params) => {
    bd.consultas.push({ sql, params });
    let respuesta = bd.cola.length > 0 ? bd.cola.shift() : bd.porDefecto;
    if (typeof respuesta === 'function') respuesta = respuesta(sql, params);
    if (respuesta instanceof Error) throw respuesta;
    return [respuesta, []];
  };

  const evento = (nombre) => async () => {
    bd.eventos.push(nombre);
  };

  bd.pool = {
    query,
    getConnection: async () => ({
      query,
      beginTransaction: evento('beginTransaction'),
      commit: evento('commit'),
      rollback: async () => {
        bd.eventos.push('rollback');
        if (bd.fallarRollback) throw new Error('rollback falló');
      },
      release: () => bd.eventos.push('release'),
    }),
  };
  bd.conexionTemporal = { query, end: evento('end') };

  // Reemplaza mysql2 para que db.js use esta base de datos falsa
  bd.instalarEnMysql = () => {
    mock.method(mysql, 'createConnection', async () => bd.conexionTemporal);
    mock.method(mysql, 'createPool', () => bd.pool);
  };

  // Deja db.js inicializado sin sembrar datos (las tablas "ya tienen" registros)
  bd.inicializar = async () => {
    const { initDB } = await import('../../config/db.js');
    bd.instalarEnMysql();
    bd.porDefecto = (sql) => (/COUNT\(\*\)/.test(sql) ? [{ total: 1 }] : []);
    await silenciar(initDB);
    bd.reiniciar();
  };

  return bd;
};

export const errorMySQL = (code) => Object.assign(new Error(code), { code });

// Ejecuta un controlador de Express con una petición y respuesta simuladas
export const ejecutar = async (controlador, { params = {}, query = {}, body, usuario, file } = {}) => {
  const res = {
    statusCode: 200,
    headers: {},
    cuerpo: undefined,
    status(codigo) {
      this.statusCode = codigo;
      return this;
    },
    json(cuerpo) {
      this.cuerpo = cuerpo;
      return this;
    },
    send(cuerpo) {
      this.cuerpo = cuerpo;
      return this;
    },
    setHeader(nombre, valor) {
      this.headers[nombre.toLowerCase()] = valor;
    },
    attachment(nombre) {
      this.headers['content-disposition'] = `attachment; filename="${nombre}"`;
    },
  };
  await controlador({ params, query, body, usuario, file, headers: {} }, res);
  return res;
};

// Oculta los console.error/log/warn esperados de los caminos de error
export const silenciar = async (fn) => {
  const originales = { error: console.error, log: console.log, warn: console.warn };
  console.error = console.log = console.warn = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, originales);
  }
};

export const USUARIOS = {
  admin: { id: 1, nombre: 'Paula Reyes', correo: 'paula@aquachile.cl', rol: 'Administrador' },
  analista: { id: 2, nombre: 'Sofía Lagos', correo: 'sofia@aquachile.cl', rol: 'Analista' },
  juan: { id: 3, nombre: 'Juan Pérez', correo: 'juan@aquachile.cl', rol: 'Evaluador' },
  camila: { id: 4, nombre: 'Camila Fuentes', correo: 'camila@aquachile.cl', rol: 'Evaluador' },
  jefatura: { id: 6, nombre: 'Marta Díaz', correo: 'marta@aquachile.cl', rol: 'Jefatura' },
};
