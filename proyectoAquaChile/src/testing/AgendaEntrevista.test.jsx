import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import AgendaEntrevista from '../components/organisms/AgendaEntrevista';
import SolicitudDetalle from '../pages/SolicitudDetalle';
import { separarCorreos, validarEntrevista } from '../utils/validaciones';
import { agendarEntrevista, simularFalloCalendar, simularSinConexion } from './apiFalsa';

// Mock de la API: las pruebas nunca llaman a Google Calendar
vi.mock('../services/api', () => import('./apiFalsa'));

const juan = { nombre: 'Juan Pérez', rol: 'Evaluador' };
const marta = { nombre: 'Marta Díaz', rol: 'Jefatura' };
const sofia = { nombre: 'Sofía Lagos', rol: 'Analista' };
const manana = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString('sv-SE');

const verDetalle = (id, usuario) =>
  render(
    <MemoryRouter initialEntries={[`/solicitudes/${id}`]}>
      <Routes>
        <Route path="/solicitudes/:id" element={<SolicitudDetalle usuario={usuario} />} />
      </Routes>
    </MemoryRouter>
  );

// Espera a que la tarjeta de la entrevista termine de cargar la reserva
const tarjeta = async () => {
  const zona = within((await screen.findByText('Entrevista psicolaboral (Google Calendar y Meet)')).closest('.card'));
  await waitFor(() => expect(zona.queryByLabelText('Cargando')).toBeNull());
  return zona;
};

const completarHorario = (zona, fecha = manana, hora = '10:30') => {
  fireEvent.change(zona.getByLabelText('Fecha'), { target: { value: fecha } });
  fireEvent.change(zona.getByLabelText('Hora de inicio'), { target: { value: hora } });
};

afterEach(() => vi.restoreAllMocks());

describe('Agendar entrevista en Google Calendar y Meet', () => {
  test('el analista agenda la entrevista y ve el enlace de Meet y a quién llegó la invitación', async () => {
    verDetalle(1, sofia);
    const zona = await tarjeta();
    expect(zona.getByText('Aún no hay una entrevista agendada para esta solicitud.')).toBeTruthy();

    await userEvent.click(zona.getByRole('button', { name: 'Agendar entrevista' }));
    expect(zona.getByLabelText(/Candidato: María González/)).toHaveProperty('checked', true);
    completarHorario(zona);
    await userEvent.type(zona.getByLabelText('Otros participantes (opcional)'), 'tester@correo-prueba.cl');
    await userEvent.click(zona.getByRole('button', { name: 'Agendar entrevista' }));

    expect(await zona.findByText('Entrevista agendada en Google Calendar. Las invitaciones fueron enviadas.')).toBeTruthy();
    expect(zona.getByText(`${manana} · 10:30 a 11:15 (45 min)`)).toBeTruthy();
    expect(zona.getByText('Agendada')).toBeTruthy();
    expect(zona.getByRole('link', { name: 'Unirse a Google Meet' }).getAttribute('href')).toBe('https://meet.google.com/abc-defg-hij');
    expect(zona.getByRole('link', { name: 'Ver en Google Calendar' })).toBeTruthy();
    expect(zona.getByText('Invitación enviada al correo de prueba proyecto.demo+mgonzalez@gmail.com.')).toBeTruthy();
    expect(zona.getByText('Invitación enviada a este correo.')).toBeTruthy();
  });

  test('reprograma con los datos anteriores precargados', async () => {
    await agendarEntrevista(3, {
      fecha: manana,
      hora: '10:30',
      duracionMinutos: 45,
      invitarCandidato: true,
      invitarEvaluador: false,
      correosAdicionales: ['tester@correo-prueba.cl'],
    });
    verDetalle(3, juan);
    const zona = await tarjeta();

    await userEvent.click(await zona.findByRole('button', { name: 'Reprogramar' }));
    expect(zona.getByLabelText('Fecha')).toHaveProperty('value', manana);
    expect(zona.getByLabelText(/Evaluador asignado/)).toHaveProperty('checked', false);
    expect(zona.getByLabelText('Otros participantes (opcional)')).toHaveProperty('value', 'tester@correo-prueba.cl');

    fireEvent.change(zona.getByLabelText('Hora de inicio'), { target: { value: '16:00' } });
    await userEvent.selectOptions(zona.getByLabelText('Duración'), '60');
    await userEvent.click(zona.getByRole('button', { name: 'Reprogramar entrevista' }));

    expect(await zona.findByText(/Google Calendar avisó del cambio/)).toBeTruthy();
    expect(zona.getByText(`${manana} · 16:00 a 17:00 (60 min)`)).toBeTruthy();
    expect(zona.getByText('Reprogramada')).toBeTruthy();
    expect(zona.getByText('Reprogramada 1 vez')).toBeTruthy();

    // Cancelar el formulario deja la reserva como estaba
    await userEvent.click(zona.getByRole('button', { name: 'Reprogramar' }));
    await userEvent.click(zona.getByRole('button', { name: 'Cancelar' }));
    expect(zona.getByText('Reprogramada 1 vez')).toBeTruthy();
  });

  test('muestra los errores de cada campo antes de llamar al servidor', async () => {
    verDetalle(1, sofia);
    const zona = await tarjeta();
    await userEvent.click(zona.getByRole('button', { name: 'Agendar entrevista' }));

    await userEvent.click(zona.getByLabelText(/Candidato:/));
    await userEvent.click(zona.getByLabelText(/Evaluador asignado/));
    await userEvent.type(zona.getByLabelText('Otros participantes (opcional)'), 'sin-arroba');
    fireEvent.change(zona.getByLabelText('Hora de inicio'), { target: { value: '07:00' } });
    await userEvent.selectOptions(zona.getByLabelText('Duración'), '');
    await userEvent.click(zona.getByRole('button', { name: 'Agendar entrevista' }));

    expect(zona.getByText('Selecciona la fecha de la entrevista.')).toBeTruthy();
    expect(zona.getByText('La entrevista debe quedar entre las 08:00 y las 20:00.')).toBeTruthy();
    expect(zona.getByText('Selecciona la duración.')).toBeTruthy();
    expect(zona.getByText('El correo "sin-arroba" no es válido.')).toBeTruthy();

    await userEvent.clear(zona.getByLabelText('Otros participantes (opcional)'));
    await userEvent.click(zona.getByRole('button', { name: 'Agendar entrevista' }));
    expect(zona.getByText('Selecciona al menos un participante.')).toBeTruthy();
  });

  test('si Google Calendar falla, muestra el error y mantiene el formulario', async () => {
    simularFalloCalendar();
    verDetalle(1, sofia);
    const zona = await tarjeta();
    await userEvent.click(zona.getByRole('button', { name: 'Agendar entrevista' }));
    completarHorario(zona);
    await userEvent.click(zona.getByRole('button', { name: 'Agendar entrevista' }));

    expect(await zona.findByText(/Google Calendar no respondió correctamente/)).toBeTruthy();
    expect(zona.getByLabelText('Fecha')).toBeTruthy();
  });
});

describe('Permisos de la entrevista', () => {
  test('Jefatura consulta la entrevista pero no puede agendar ni reprogramar', async () => {
    verDetalle(1, marta);
    const vacia = await tarjeta();
    expect(vacia.queryByRole('button', { name: 'Agendar entrevista' })).toBeNull();
  });

  test('Jefatura ve la reserva existente sin el botón de reprogramar', async () => {
    await agendarEntrevista(2, {
      fecha: manana,
      hora: '09:00',
      duracionMinutos: 30,
      invitarCandidato: true,
      invitarEvaluador: true,
      correosAdicionales: [],
    });
    verDetalle(2, marta);
    const zona = await tarjeta();
    expect(await zona.findByRole('link', { name: 'Unirse a Google Meet' })).toBeTruthy();
    expect(zona.queryByRole('button', { name: 'Reprogramar' })).toBeNull();
  });

  test('una solicitud cerrada no permite agendar', async () => {
    verDetalle(4, juan);
    const zona = await tarjeta();
    expect(zona.getByText('La solicitud está cerrada y no tiene una entrevista agendada.')).toBeTruthy();
    expect(zona.queryByRole('button', { name: 'Agendar entrevista' })).toBeNull();
  });

  test('muestra el error de carga y permite reintentar', async () => {
    simularSinConexion();
    const solicitud = { id: 1, estado: 'Pendiente', evaluador: 'Juan Pérez', nombreCandidato: 'María González', correo: 'mgonzalez@ejemplo.cl' };
    render(<AgendaEntrevista solicitud={solicitud} usuario={sofia} />);
    expect(await screen.findByText(/No se pudo conectar/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });
});

describe('Validación de la entrevista', () => {
  const ahora = new Date(2026, 11, 16, 12, 0);
  const base = { fecha: '2026-12-17', hora: '10:00', duracionMinutos: '45', invitarCandidato: true, invitarEvaluador: false, correosAdicionales: '' };

  test('acepta una entrevista futura dentro de la jornada', () => {
    expect(validarEntrevista(base, ahora)).toEqual({});
  });

  test('rechaza fechas pasadas, entrevistas que terminan después de las 20:00 y más de 5 correos', () => {
    expect(validarEntrevista({ ...base, fecha: '2026-12-16', hora: '11:00' }, ahora).fecha).toMatch(/futura/);
    expect(validarEntrevista({ ...base, hora: '19:30' }, ahora).hora).toMatch(/08:00 y las 20:00/);
    expect(validarEntrevista({ ...base, hora: '' }, ahora).hora).toBe('Selecciona la hora de inicio.');
    const seis = Array.from({ length: 6 }, (_, i) => `p${i}@correo.cl`).join(', ');
    expect(validarEntrevista({ ...base, correosAdicionales: seis }, ahora).correosAdicionales).toMatch(/hasta 5/);
  });

  test('separa correos escritos con comas, punto y coma o saltos de línea', () => {
    expect(separarCorreos(' a@b.cl, c@d.cl;\ne@f.cl ,, ')).toEqual(['a@b.cl', 'c@d.cl', 'e@f.cl']);
    expect(separarCorreos(undefined)).toEqual([]);
  });
});
