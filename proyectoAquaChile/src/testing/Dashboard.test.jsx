import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from '../pages/Dashboard';
import { evaluarSolicitud, simularSinConexion } from './apiFalsa';

// Mock de la API: la página recibe datos fijos, sin backend
vi.mock('../services/api', () => import('./apiFalsa'));

const verDashboard = (rol = 'Jefatura') =>
  render(
    <MemoryRouter>
      <Dashboard usuario={{ nombre: 'Marta Díaz', rol }} />
    </MemoryRouter>
  );

const totalDeTarjeta = async (titulo) =>
  (await screen.findByText(titulo)).closest('.card-body').querySelector('.indicador-valor').textContent;

afterEach(() => vi.restoreAllMocks());

describe('Dashboard', () => {
  test('muestra indicadores a los roles de negocio', async () => {
    await evaluarSolicitud(3, { estado: 'Rechazada' });
    verDashboard();

    expect(await totalDeTarjeta('Total de Candidatos')).toBe('4');
    expect(await totalDeTarjeta('Solicitudes Pendientes')).toBe('2');
    expect(await totalDeTarjeta('En Proceso')).toBe('0');
    expect(await totalDeTarjeta('Finalizadas')).toBe('1');
    expect(await totalDeTarjeta('Rechazadas')).toBe('1');
  });

  test('avisa cuando el servidor no responde a un rol de negocio', async () => {
    simularSinConexion();
    verDashboard();

    expect(await screen.findByText(/No se pudo conectar/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });

  test('solo el administrador ve las pruebas y el reset; oculta las métricas de negocio', async () => {
    const { unmount } = verDashboard('Jefatura');
    await screen.findByText('Total de Candidatos');
    expect(screen.queryByRole('button', { name: 'Resetear datos de prueba' })).toBeNull();
    unmount();

    await evaluarSolicitud(3, { estado: 'Rechazada' });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    verDashboard('Administrador');
    expect(screen.queryByText('Total de Candidatos')).toBeNull();
    expect(screen.getByRole('button', { name: 'Enviar correo de prueba' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Agendar cita de prueba' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Resetear datos de prueba' }));

    expect(await screen.findByText('Datos de prueba restaurados.')).toBeTruthy();
  });
});
