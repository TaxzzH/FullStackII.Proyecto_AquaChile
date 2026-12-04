import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import AsistenteIA from '../components/organisms/AsistenteIA';
import SolicitudDetalle from '../pages/SolicitudDetalle';
import { simularSinConexion } from './apiFalsa';

// Mock de la API: el asistente recibe una respuesta fija y nunca llama a Gemini
vi.mock('../services/api', () => import('./apiFalsa'));

const sofia = { nombre: 'Sofía Lagos', rol: 'Analista' };
const solicitud = { id: 2, cargo: 'Analista de Calidad', familiaCargo: 'Calidad' };

// user-event reemplaza el portapapeles al iniciar; después se pone el simulado
const prepararUsuario = (writeText = vi.fn().mockResolvedValue()) => {
  const user = userEvent.setup();
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText }, configurable: true });
  return { user, writeText };
};

afterEach(() => vi.restoreAllMocks());

describe('AsistenteIA', () => {
  test('genera la guía y muestra advertencia, criterios y datos usados', async () => {
    const { user } = prepararUsuario();
    render(<AsistenteIA solicitud={solicitud} usuario={sofia} />);

    expect(screen.getByText(/No evalúa al postulante ni decide su contratación o descarte/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Generar guía de entrevista' }));

    expect(await screen.findByText('Revisión humana obligatoria.')).toBeTruthy();
    expect(screen.getByText('Cuéntame de una vez en que resolviste un problema junto a tu equipo.')).toBeTruthy();
    expect(screen.getByText(/La oferta menciona coordinación/)).toBeTruthy();
    expect(screen.getByText('La oferta no detalla el turno.')).toBeTruthy();

    // Transparencia: qué se envió y qué no
    expect(screen.getByText('Datos enviados a gemini-3.5-flash')).toBeTruthy();
    expect(screen.getByText('No se enviaron')).toBeTruthy();
    expect(screen.getByText('Archivo CV')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Generar de nuevo' })).toBeTruthy();
  });

  test('exige revisión humana antes de copiar las preguntas', async () => {
    const { user, writeText } = prepararUsuario();
    render(<AsistenteIA solicitud={solicitud} usuario={sofia} />);
    await user.click(screen.getByRole('button', { name: 'Generar guía de entrevista' }));

    const copiar = await screen.findByRole('button', { name: 'Copiar preguntas revisadas' });
    expect(copiar.disabled).toBe(true);

    await user.click(screen.getByLabelText(/Revisé estas sugerencias/));
    expect(copiar.disabled).toBe(false);
    await user.click(copiar);

    expect(writeText).toHaveBeenCalledOnce();
    expect(writeText.mock.calls[0][0]).toMatch(/Revisada por: Sofía Lagos/);
    expect(writeText.mock.calls[0][0]).toMatch(/1\. Cuéntame de una vez/);
    expect(screen.getByText('Preguntas copiadas.')).toBeTruthy();
  });

  test('envía las notas del analista y las muestra entre los datos usados', async () => {
    const { user } = prepararUsuario();
    render(<AsistenteIA solicitud={solicitud} usuario={sofia} />);

    await user.type(screen.getByLabelText(/Notas para orientar/), 'Experiencia en planta');
    expect(screen.getByText(/21\/1500/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Generar guía de entrevista' }));

    const notas = await screen.findByText('Tus notas (anonimizadas):');
    expect(notas.closest('li').textContent).toBe('Tus notas (anonimizadas): Experiencia en planta');
  });

  test('muestra el error si el servicio de IA falla', async () => {
    const { user } = prepararUsuario();
    simularSinConexion();
    render(<AsistenteIA solicitud={solicitud} usuario={sofia} />);

    await user.click(screen.getByRole('button', { name: 'Generar guía de entrevista' }));
    expect(await screen.findByText('No se pudo conectar con el servidor.')).toBeTruthy();
  });

  test('avisa si no se puede copiar al portapapeles', async () => {
    const { user } = prepararUsuario(vi.fn().mockRejectedValue(new Error('bloqueado')));
    render(<AsistenteIA solicitud={solicitud} usuario={sofia} />);
    await user.click(screen.getByRole('button', { name: 'Generar guía de entrevista' }));

    await user.click(await screen.findByLabelText(/Revisé estas sugerencias/));
    await user.click(screen.getByRole('button', { name: 'Copiar preguntas revisadas' }));
    expect(await screen.findByText(/No se pudo copiar automáticamente/)).toBeTruthy();
  });
});

describe('AsistenteIA dentro del detalle de la solicitud', () => {
  const verDetalle = (usuario) =>
    render(
      <MemoryRouter initialEntries={['/solicitudes/1']}>
        <Routes>
          <Route path="/solicitudes/:id" element={<SolicitudDetalle usuario={usuario} />} />
        </Routes>
      </MemoryRouter>
    );

  test('aparece para el evaluador asignado', async () => {
    verDetalle({ nombre: 'Juan Pérez', rol: 'Evaluador' });
    expect(await screen.findByText('Asistente de entrevista con IA')).toBeTruthy();
  });

  test('no aparece para Administrador', async () => {
    verDetalle({ nombre: 'Paula Reyes', rol: 'Administrador' });
    expect(await screen.findByText('Solicitud de María González')).toBeTruthy();
    expect(screen.queryByText('Asistente de entrevista con IA')).toBeNull();
  });
});
