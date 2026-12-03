import assert from 'node:assert/strict';
import test from 'node:test';
import { validarOferta } from '../controllers/ofertaController.js';

const ofertaValida = {
  cargo: 'Operador de Planta',
  categoria: 'Operaciones',
  ubicacion: 'Puerto Montt',
  modalidad: 'Presencial',
  fechaPublicacion: '2026-10-15',
  cupos: 4,
  descripcion: 'Descripción',
  funciones: 'Funciones',
  requisitos: 'Requisitos',
  beneficios: 'Beneficios',
  sueldo: '$750.000',
  publicada: true,
};

test('acepta ofertas completas con datos válidos', () => {
  assert.equal(validarOferta(ofertaValida), null);
});

test('rechaza fechas inexistentes, modalidades desconocidas y cupos inválidos', () => {
  assert.match(validarOferta({ ...ofertaValida, fechaPublicacion: '2026-02-31' }), /fecha de publicación/);
  assert.match(validarOferta({ ...ofertaValida, modalidad: 'Mixta' }), /modalidad/);
  assert.match(validarOferta({ ...ofertaValida, cupos: 0 }), /cupos/);
});

test('rechaza campos que exceden el tamaño de las columnas de base de datos', () => {
  assert.match(validarOferta({ ...ofertaValida, cargo: 'x'.repeat(151) }), /150 caracteres/);
});
