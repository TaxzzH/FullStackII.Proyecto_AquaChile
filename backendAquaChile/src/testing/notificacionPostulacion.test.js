import assert from 'node:assert/strict';
import test from 'node:test';
import { enviarRegistroPostulacion } from '../services/notificacionPostulacion.js';

const entornoAnterior = {
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  CORREO_PROYECTO: process.env.CORREO_PROYECTO,
  RESEND_FROM: process.env.RESEND_FROM,
};

test.after(() => {
  for (const [clave, valor] of Object.entries(entornoAnterior)) {
    if (valor === undefined) delete process.env[clave];
    else process.env[clave] = valor;
  }
});

test('no intenta enviar si falta la configuración de Resend', async () => {
  process.env.RESEND_API_KEY = '';
  process.env.CORREO_PROYECTO = '';
  const fetchImpl = async () => assert.fail('No debe llamar a Resend sin configuración');

  const resultado = await enviarRegistroPostulacion({}, { fetchImpl });

  assert.equal(resultado.enviada, false);
  assert.match(resultado.error, /RESEND_API_KEY o CORREO_PROYECTO/);
});

test('envía el registro al buzón del proyecto sin adjuntar el CV', async () => {
  process.env.RESEND_API_KEY = 're-prueba';
  process.env.CORREO_PROYECTO = 'aqua.proyecto@gmail.com';
  process.env.RESEND_FROM = '';
  let llamada;
  const resultado = await enviarRegistroPostulacion({
    nombre: '<Valentina>',
    correo: 'valentina@example.test',
    telefono: '+56 9 1234 5678',
    cargo: 'Analista de Calidad',
    evaluador: 'Camila Fuentes',
    fecha: '2026-12-16',
    solicitudId: 40,
    postulacionId: 50,
  }, {
    fetchImpl: async (url, opciones) => {
      llamada = { url, opciones };
      return { ok: true, json: async () => ({ id: 'email-123' }) };
    },
  });

  assert.deepEqual(resultado, { enviada: true, id: 'email-123' });
  assert.equal(llamada.url, 'https://api.resend.com/emails');
  assert.equal(llamada.opciones.headers.Authorization, 'Bearer re-prueba');
  const mensaje = JSON.parse(llamada.opciones.body);
  assert.deepEqual(mensaje.to, ['aqua.proyecto@gmail.com']);
  assert.equal(mensaje.from, 'AquaChile <onboarding@resend.dev>');
  assert.match(mensaje.text, /ID de solicitud: 40/);
  assert.match(mensaje.html, /&lt;Valentina&gt;/);
  assert.equal('attachments' in mensaje, false);
});

test('devuelve los errores de Resend y los fallos de conexión', async () => {
  process.env.RESEND_API_KEY = 're-prueba';
  process.env.CORREO_PROYECTO = 'aqua.proyecto@gmail.com';

  const rechazo = await enviarRegistroPostulacion({}, {
    fetchImpl: async () => ({
      ok: false,
      status: 403,
      json: async () => ({ message: 'Recipient not allowed' }),
    }),
  });
  assert.deepEqual(rechazo, { enviada: false, error: 'Recipient not allowed' });

  const sinConexion = await enviarRegistroPostulacion({}, {
    fetchImpl: async () => { throw new Error('red caída'); },
  });
  assert.equal(sinConexion.enviada, false);
  assert.match(sinConexion.error, /red caída/);
});
