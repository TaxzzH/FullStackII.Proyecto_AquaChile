import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import test from 'node:test';
import { crearAutenticadorJWT } from '../middlewares/authMiddleware.js';

const SECRET = process.env.JWT_SECRET || 'dev-secret-aquachile-cambiar-en-prod';

const ejecutarMiddleware = async (usuarioActual, rolToken = 'Administrador') => {
  const req = {
    headers: {
      authorization: `Bearer ${jwt.sign({ sub: 8, rol: rolToken }, SECRET)}`,
    },
  };
  const resultado = { status: 200, cuerpo: null, siguiente: false };
  const res = {
    status(codigo) {
      resultado.status = codigo;
      return this;
    },
    json(cuerpo) {
      resultado.cuerpo = cuerpo;
      return this;
    },
  };
  const middleware = crearAutenticadorJWT(async () => usuarioActual);
  await middleware(req, res, () => {
    resultado.siguiente = true;
  });
  return { req, resultado };
};

test('la autenticación usa el rol actual de la base de datos, no el rol del JWT', async () => {
  const { req, resultado } = await ejecutarMiddleware({
    id: 8,
    nombre: 'Usuario de prueba',
    correo: 'prueba@aquachile.cl',
    rol: 'Analista',
    activo: true,
  });

  assert.equal(resultado.siguiente, true);
  assert.equal(req.usuario.rol, 'Analista');
});

test('la autenticación rechaza una cuenta desactivada', async () => {
  const { resultado } = await ejecutarMiddleware({
    id: 8,
    nombre: 'Usuario de prueba',
    correo: 'prueba@aquachile.cl',
    rol: 'Administrador',
    activo: false,
  });

  assert.equal(resultado.status, 401);
  assert.match(resultado.cuerpo.error, /ya no está activa/);
});
