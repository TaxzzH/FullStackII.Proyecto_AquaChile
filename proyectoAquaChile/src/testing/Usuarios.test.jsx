import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Usuarios from '../pages/Usuarios';
import Login from '../pages/Login';
import { actualizarUsuario, obtenerUsuarios, reiniciarApiFalsa } from './apiFalsa';

vi.mock('../services/api', () => import('./apiFalsa'));

const admin = { id: 1, nombre: 'Paula Reyes', rol: 'Administrador' };

beforeEach(() => reiniciarApiFalsa());

describe('Usuarios', () => {
  test('el administrador crea una cuenta con el rol seleccionado', async () => {
    render(<MemoryRouter><Usuarios usuarioActual={admin} /></MemoryRouter>);

    await userEvent.type(screen.getByLabelText('Nombre'), 'Nuevo Usuario');
    await userEvent.type(screen.getByLabelText('Correo'), 'nuevo@aquachile.cl');
    await userEvent.type(screen.getByLabelText('Contraseña inicial'), 'ClaveSegura2026!');
    await userEvent.selectOptions(screen.getByLabelText('Rol'), 'Analista');
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }));

    expect(await screen.findByText('La cuenta fue creada correctamente.')).toBeTruthy();
    expect(await obtenerUsuarios()).toEqual(expect.arrayContaining([
      expect.objectContaining({ nombre: 'Nuevo Usuario', rol: 'Analista', activo: true }),
    ]));
  });

  test('permite cambiar roles y bloquea modificaciones a la propia cuenta', async () => {
    render(<MemoryRouter><Usuarios usuarioActual={admin} /></MemoryRouter>);

    await userEvent.selectOptions(await screen.findByLabelText('Rol de Sofía Lagos'), 'Jefatura');
    await userEvent.click(screen.getAllByRole('button', { name: 'Guardar' })[1]);

    expect(await screen.findByText('El rol de Sofía Lagos se actualizó a Jefatura.')).toBeTruthy();
    expect((await obtenerUsuarios()).find((usuario) => usuario.id === 2).rol).toBe('Jefatura');
    expect(screen.getByLabelText('Rol de Paula Reyes').disabled).toBe(true);
  });

  test('el administrador puede desactivar y reactivar otras cuentas', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MemoryRouter><Usuarios usuarioActual={admin} /></MemoryRouter>);

    const fila = (await screen.findByText('Sofía Lagos')).closest('tr');
    await userEvent.click(within(fila).getByRole('button', { name: 'Desactivar' }));
    expect(await screen.findByText('La cuenta de Sofía Lagos quedó inactiva.')).toBeTruthy();
    expect((await obtenerUsuarios()).find((usuario) => usuario.id === 2).activo).toBe(false);

    const filaActualizada = screen.getByText('Sofía Lagos').closest('tr');
    await userEvent.click(within(filaActualizada).getByRole('button', { name: 'Activar' }));
    expect(await screen.findByText('La cuenta de Sofía Lagos quedó activa.')).toBeTruthy();
    expect((await obtenerUsuarios()).find((usuario) => usuario.id === 2).activo).toBe(true);
  });

  test('el administrador puede eliminar otra cuenta, pero no la propia', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MemoryRouter><Usuarios usuarioActual={admin} /></MemoryRouter>);

    const fila = (await screen.findByText('Sofía Lagos')).closest('tr');
    await userEvent.click(within(fila).getByRole('button', { name: 'Eliminar cuenta de Sofía Lagos' }));

    expect(await screen.findByText('La cuenta de Sofía Lagos fue eliminada.')).toBeTruthy();
    expect((await obtenerUsuarios()).some((usuario) => usuario.id === 2)).toBe(false);
    expect(screen.getByRole('button', { name: 'Eliminar cuenta de Paula Reyes' }).disabled).toBe(true);
  });

  test('el login muestra el rol vigente en sus accesos rápidos', async () => {
    await actualizarUsuario(2, { rol: 'Jefatura' });
    render(<MemoryRouter><Login usuario={null} onIngresar={vi.fn()} /></MemoryRouter>);

    expect(await screen.findByRole('button', { name: 'Sofía Lagos (Jefatura)' })).toBeTruthy();
  });
});
