import assert from 'node:assert/strict';
import test from 'node:test';
import { ROLES_USUARIO, validarNuevoUsuario } from '../controllers/usuariosController.js';

test('la creación de usuario valida datos mínimos y admite todos los roles', () => {
  for (const rol of ROLES_USUARIO) {
    assert.equal(validarNuevoUsuario({
      nombre: 'Usuario de prueba',
      correo: 'prueba@aquachile.cl',
      password: 'ClaveSegura2026!',
      rol,
    }), null);
  }
});

test('la creación de usuario rechaza correo, contraseña y rol inválidos', () => {
  const datos = {
    nombre: 'Usuario de prueba',
    correo: 'prueba@aquachile.cl',
    password: 'ClaveSegura2026!',
    rol: 'Jefatura',
  };
  assert.match(validarNuevoUsuario({ ...datos, correo: 'correo-invalido' }), /correo electrónico válido/);
  assert.match(validarNuevoUsuario({ ...datos, password: 'corta' }), /al menos 8 caracteres/);
  assert.match(validarNuevoUsuario({ ...datos, rol: 'Superusuario' }), /rol seleccionado/);
});
