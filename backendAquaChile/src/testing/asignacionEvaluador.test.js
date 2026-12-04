import assert from 'node:assert/strict';
import test from 'node:test';
import { seleccionarEvaluadorMenosCargado } from '../services/asignacionEvaluador.js';

test('elige el Evaluador con menos solicitudes asignadas', () => {
  const evaluadores = [
    { id: 1, nombre: 'Juan Pérez', solicitudesAsignadas: 4 },
    { id: 2, nombre: 'Camila Fuentes', solicitudesAsignadas: 1 },
    { id: 3, nombre: 'Rodrigo Vera', solicitudesAsignadas: 2 },
  ];

  assert.equal(seleccionarEvaluadorMenosCargado(evaluadores), 'Camila Fuentes');
});

test('resuelve empates por ID de usuario y devuelve null si no hay Evaluadores', () => {
  const evaluadores = [
    { id: 5, nombre: 'Rodrigo Vera', solicitudesAsignadas: '2' },
    { id: 3, nombre: 'Camila Fuentes', solicitudesAsignadas: 2 },
  ];

  assert.equal(seleccionarEvaluadorMenosCargado(evaluadores), 'Camila Fuentes');
  assert.equal(seleccionarEvaluadorMenosCargado([]), null);
});
