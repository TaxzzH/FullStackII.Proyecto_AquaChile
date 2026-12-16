import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import Dashboard from '../pages/Dashboard';
import { agendaFake, agendarCita } from '../services/googleCalendarService';
vi.mock('../services/api', () => import('./apiFalsa'));

const respuestaFetch = (cuerpo, ok = true) =>
  vi.fn().mockResolvedValue({ ok, json: async () => cuerpo });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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
