import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import Dashboard from '../pages/Dashboard';
import { agendaFake, agendarCita } from '../services/googleCalendarService';
import { enviarPostulacion } from '../services/resendService';
import { datosFake } from '../templates';

// Mock del SDK de Resend: las pruebas nunca envían correos reales
const envioResend = vi.hoisted(() => vi.fn());
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: envioResend };
  },
}));
vi.mock('../services/api', () => import('./apiFalsa'));

const respuestaFetch = (cuerpo, ok = true) =>
  vi.fn().mockResolvedValue({ ok, json: async () => cuerpo });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  envioResend.mockReset();
});

describe('Resend', () => {
  test('envía el correo con la plantilla de datos de prueba', async () => {
    envioResend.mockResolvedValue({ data: { id: 'correo-1' }, error: null });

    const resultado = await enviarPostulacion();

    expect(resultado).toEqual({ data: { id: 'correo-1' } });
    const correo = envioResend.mock.calls[0][0];
    expect(correo.subject).toBe('Confirmación de postulación - AquaChile');
    expect(correo.from).toMatch(/onboarding@resend\.dev/);
    expect(correo.html).toContain(datosFake.nombre);
  });

  test('retorna el error que entrega Resend', async () => {
    envioResend.mockResolvedValue({ data: null, error: { message: 'API key is invalid' } });
    expect(await enviarPostulacion()).toEqual({ error: { message: 'API key is invalid' } });
  });
});

describe('Google Calendar', () => {
  test('crea el evento por el proxy con el token y el horario de agendaFake', async () => {
    const fetchSimulado = respuestaFetch({ id: 'evento-1' });
    vi.stubGlobal('fetch', fetchSimulado);

    expect(await agendarCita()).toEqual({ data: { id: 'evento-1' } });

    const [url, opciones] = fetchSimulado.mock.calls[0];
    expect(url).toMatch(/^\/gcal-api\/calendar\/v3\/calendars\/.+\/events$/);
    expect(opciones.method).toBe('POST');
    expect(opciones.headers.Authorization).toMatch(/^Bearer /);
    const evento = JSON.parse(opciones.body);
    expect(evento.summary).toBe(`Entrevista AquaChile — ${agendaFake.nombre}`);
    expect(evento.start).toEqual({ dateTime: `${agendaFake.fecha}T${agendaFake.hora}:00-03:00`, timeZone: 'America/Santiago' });
  });

  test('retorna el error de Google si el token no sirve', async () => {
    vi.stubGlobal('fetch', respuestaFetch({ error: { message: 'Invalid Credentials' } }, false));
    expect(await agendarCita()).toEqual({ error: { message: 'Invalid Credentials' } });
  });
});

describe('Botones de prueba del Dashboard', () => {
  const verDashboard = () =>
    render(
      <MemoryRouter>
        <Dashboard usuario={{ nombre: 'Paula Reyes', rol: 'Administrador' }} />
      </MemoryRouter>
    );

  test('muestra el resultado del correo de prueba', async () => {
    envioResend.mockResolvedValueOnce({ data: { id: 'correo-9' }, error: null });
    envioResend.mockResolvedValueOnce({ data: null, error: { message: 'API key is invalid' } });
    verDashboard();
    const boton = screen.getByRole('button', { name: 'Enviar correo de prueba' });

    await userEvent.click(boton);
    expect(await screen.findByText('Correo enviado con Resend (id correo-9).')).toBeTruthy();

    await userEvent.click(boton);
    expect(await screen.findByText('No se pudo enviar el correo: API key is invalid')).toBeTruthy();
  });

  test('muestra el resultado de agendar la cita', async () => {
    verDashboard();
    const boton = screen.getByRole('button', { name: 'Agendar cita de prueba' });

    vi.stubGlobal('fetch', respuestaFetch({ id: 'evento-7' }));
    await userEvent.click(boton);
    expect(await screen.findByText('Cita agendada con éxito (ID: evento-7)')).toBeTruthy();

    vi.stubGlobal('fetch', respuestaFetch({ error: { message: 'Invalid Credentials' } }, false));
    await userEvent.click(boton);
    expect(await screen.findByText('Error al agendar: Invalid Credentials')).toBeTruthy();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin red')));
    await userEvent.click(boton);
    expect(await screen.findByText('Ocurrió un error al intentar agendar la cita.')).toBeTruthy();
  });
});
