import { getPool } from '../config/db.js';
import {
  ErrorCalendar,
  calendarConfigurado,
  correoDeInvitacion,
  crearEventoEntrevista,
  eliminarEvento,
  reprogramarEvento,
} from '../services/googleCalendar.js';

// Reserva de la entrevista psicolaboral: un evento de Google Calendar con enlace de Meet por solicitud.
// La base de datos guarda el identificador del evento, la fecha, el estado y los enlaces para consultarla y reprogramarla.

export const DURACIONES_PERMITIDAS = [30, 45, 60, 90];
const HORA_INICIO_JORNADA = '08:00';
const HORA_FIN_JORNADA = '20:00';
const MAX_CORREOS_ADICIONALES = 5;
const ESTADOS_CERRADOS = ['Finalizada', 'Rechazada'];

const SELECT_RESERVA = `
  SELECT
    id,
    solicitudId,
    eventoId,
    DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha,
    TIME_FORMAT(hora, '%H:%i') AS hora,
    duracionMinutos,
    participantes,
    meetUrl,
    calendarUrl,
    estado,
    reprogramaciones,
    DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') AS actualizadoEn
  FROM reservas
  WHERE solicitudId = ?
`;

const esCorreo = (valor) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
const aMinutos = (hora) => {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
};

// Mismas reglas que el formulario del frontend: el servidor no confía solo en el navegador
export const validarReserva = (datos, ahora = new Date()) => {
  const { fecha, hora, duracionMinutos, invitarCandidato, invitarEvaluador, correosAdicionales = [] } = datos ?? {};

  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return 'La fecha debe tener el formato AAAA-MM-DD.';
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const dia0 = new Date(anio, mes - 1, dia);
  if (dia0.getFullYear() !== anio || dia0.getMonth() !== mes - 1 || dia0.getDate() !== dia) return 'La fecha no existe.';

  if (typeof hora !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return 'La hora debe tener el formato HH:MM.';
  if (!DURACIONES_PERMITIDAS.includes(Number(duracionMinutos))) {
    return `La duración debe ser de ${DURACIONES_PERMITIDAS.join(', ')} minutos.`;
  }
  const inicio = aMinutos(hora);
  if (inicio < aMinutos(HORA_INICIO_JORNADA) || inicio + Number(duracionMinutos) > aMinutos(HORA_FIN_JORNADA)) {
    return `La entrevista debe quedar entre las ${HORA_INICIO_JORNADA} y las ${HORA_FIN_JORNADA}.`;
  }
  const [h, m] = hora.split(':').map(Number);
  if (new Date(anio, mes - 1, dia, h, m) <= ahora) return 'La entrevista debe agendarse en una fecha y hora futura.';

  if (!Array.isArray(correosAdicionales)) return 'Los correos adicionales deben enviarse como lista.';
  if (correosAdicionales.length > MAX_CORREOS_ADICIONALES) {
    return `Puedes agregar hasta ${MAX_CORREOS_ADICIONALES} correos adicionales.`;
  }
  const invalido = correosAdicionales.find((correo) => typeof correo !== 'string' || !esCorreo(correo.trim()));
  if (invalido !== undefined) return `El correo "${invalido}" no es válido.`;

  if (!invitarCandidato && !invitarEvaluador && correosAdicionales.length === 0) {
    return 'Selecciona al menos un participante.';
  }
  return null;
};

const cargarSolicitud = async (id) => {
  const [filas] = await getPool().query(
    `SELECT s.id, s.estado, s.evaluador, s.cargo, c.nombre AS nombreCandidato, c.correo AS correoCandidato,
            (SELECT u.correo FROM usuarios u WHERE u.nombre = s.evaluador AND u.rol = 'Evaluador' LIMIT 1) AS correoEvaluador
     FROM solicitudes s
     JOIN candidatos c ON s.candidatoId = c.id
     WHERE s.id = ?`,
    [id]
  );
  return filas[0];
};

const cargarReserva = async (solicitudId) => {
  const [filas] = await getPool().query(SELECT_RESERVA, [solicitudId]);
  if (filas.length === 0) return null;
  let participantes = [];
  try {
    participantes = JSON.parse(filas[0].participantes);
  } catch {
    participantes = [];
  }
  return { ...filas[0], participantes };
};

const esOtroEvaluador = (usuario, solicitud) =>
  usuario?.rol === 'Evaluador' && solicitud.evaluador !== usuario.nombre;

// Arma la lista de participantes y a qué correo llega la invitación de cada uno
const armarParticipantes = (datos, solicitud) => {
  const participantes = [];
  if (datos.invitarCandidato) {
    participantes.push({ rol: 'Candidato', nombre: solicitud.nombreCandidato, correo: solicitud.correoCandidato });
  }
  if (datos.invitarEvaluador) {
    participantes.push({ rol: 'Evaluador', nombre: solicitud.evaluador, correo: solicitud.correoEvaluador });
  }
  for (const correo of datos.correosAdicionales ?? []) {
    participantes.push({ rol: 'Invitado', nombre: null, correo: correo.trim().toLowerCase() });
  }
  return participantes.map((p) => ({ ...p, invitadoComo: correoDeInvitacion(p.correo) }));
};

const invitadosDe = (participantes) => [
  ...new Set(participantes.map((p) => p.invitadoComo).filter(Boolean)),
];

// Validaciones comunes de agendar y reprogramar. Retorna { error } o { solicitud, participantes, invitados }
const prepararReserva = async (req) => {
  const errorDatos = validarReserva(req.body);
  if (errorDatos) return { status: 400, error: errorDatos };

  const solicitud = await cargarSolicitud(req.params.id);
  if (!solicitud) return { status: 404, error: 'Solicitud no encontrada.' };
  if (esOtroEvaluador(req.usuario, solicitud)) {
    return { status: 403, error: 'Solo el evaluador asignado puede agendar la entrevista de esta solicitud.' };
  }
  if (ESTADOS_CERRADOS.includes(solicitud.estado)) {
    return { status: 409, error: `La solicitud está ${solicitud.estado.toLowerCase()}: ya no se pueden agendar entrevistas.` };
  }
  if (req.body.invitarEvaluador && !solicitud.correoEvaluador) {
    return { status: 400, error: 'El evaluador asignado no tiene una cuenta con correo para invitarlo.' };
  }

  const participantes = armarParticipantes(req.body, solicitud);
  const invitados = invitadosDe(participantes);
  if (invitados.length === 0) {
    return {
      status: 400,
      error: 'Ningún participante tiene un correo al que se pueda enviar la invitación. Configura CORREO_PROYECTO o agrega un correo de prueba.',
    };
  }
  if (!calendarConfigurado()) {
    return { status: 503, error: 'Google Calendar no está configurado en el servidor. Revisa las variables GOOGLE_CALENDAR_* del .env.' };
  }
  return { solicitud, participantes, invitados };
};

const respuestaErrorCalendar = (res, error, accion) => {
  console.error(`Error de Google Calendar al ${accion}:`, error);
  return res.status(502).json({ error: `Google Calendar no respondió correctamente: ${error.message}` });
};

// GET /solicitudes/:id/reserva
export const obtenerReserva = async (req, res) => {
  try {
    const solicitud = await cargarSolicitud(req.params.id);
    if (!solicitud) return res.status(404).json({ error: 'Solicitud no encontrada.' });
    if (esOtroEvaluador(req.usuario, solicitud)) {
      return res.status(403).json({ error: 'Solo puedes consultar solicitudes asignadas a ti.' });
    }
    return res.json({ reserva: await cargarReserva(req.params.id) });
  } catch (error) {
    console.error('Error al consultar la reserva:', error);
    return res.status(500).json({ error: 'Error al consultar la entrevista agendada.' });
  }
};

// POST /solicitudes/:id/reserva
export const agendarEntrevista = async (req, res) => {
  try {
    const preparada = await prepararReserva(req);
    if (preparada.error) return res.status(preparada.status).json({ error: preparada.error });
    const { solicitud, participantes, invitados } = preparada;

    if (await cargarReserva(solicitud.id)) {
      return res.status(409).json({ error: 'Esta solicitud ya tiene una entrevista agendada. Usa la opción de reprogramar.' });
    }

    const { fecha, hora } = req.body;
    const duracionMinutos = Number(req.body.duracionMinutos);
    let evento;
    try {
      evento = await crearEventoEntrevista({
        titulo: `Entrevista psicolaboral — ${solicitud.cargo} (${solicitud.nombreCandidato})`,
        descripcion: [
          `Entrevista psicolaboral para el cargo ${solicitud.cargo}.`,
          `Solicitud N.° ${solicitud.id}. Evaluador(a): ${solicitud.evaluador}.`,
          'Agendada desde el MVP de AquaChile (entorno académico con datos ficticios).',
        ].join('\n'),
        fecha,
        hora,
        duracionMinutos,
        invitados,
        solicitudId: solicitud.id,
      });
    } catch (error) {
      if (error instanceof ErrorCalendar) return respuestaErrorCalendar(res, error, 'agendar');
      throw error;
    }

    try {
      await getPool().query(
        `INSERT INTO reservas
          (solicitudId, eventoId, fecha, hora, duracionMinutos, participantes, meetUrl, calendarUrl, estado, creadoPor, actualizadoPor)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Agendada', ?, ?)`,
        [
          solicitud.id, evento.eventoId, fecha, hora, duracionMinutos, JSON.stringify(participantes),
          evento.meetUrl, evento.calendarUrl, req.usuario?.id ?? null, req.usuario?.id ?? null,
        ]
      );
    } catch (error) {
      // Sin fila en la base de datos el evento quedaría huérfano: se elimina para mantener la consistencia
      await eliminarEvento(evento.eventoId).catch((errorLimpieza) =>
        console.error('No se pudo eliminar el evento huérfano de Google Calendar:', errorLimpieza)
      );
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'Esta solicitud ya tiene una entrevista agendada. Usa la opción de reprogramar.' });
      }
      throw error;
    }

    return res.status(201).json({
      mensaje: 'Entrevista agendada en Google Calendar. Las invitaciones fueron enviadas.',
      reserva: await cargarReserva(solicitud.id),
    });
  } catch (error) {
    console.error('Error al agendar la entrevista:', error);
    return res.status(500).json({ error: 'Error al guardar la entrevista agendada.' });
  }
};

// PATCH /solicitudes/:id/reserva
export const reprogramarEntrevista = async (req, res) => {
  try {
    const preparada = await prepararReserva(req);
    if (preparada.error) return res.status(preparada.status).json({ error: preparada.error });
    const { solicitud, participantes, invitados } = preparada;

    const anterior = await cargarReserva(solicitud.id);
    if (!anterior) {
      return res.status(404).json({ error: 'Esta solicitud no tiene una entrevista agendada para reprogramar.' });
    }

    const { fecha, hora } = req.body;
    const duracionMinutos = Number(req.body.duracionMinutos);
    let evento;
    try {
      evento = await reprogramarEvento(anterior.eventoId, { fecha, hora, duracionMinutos, invitados });
    } catch (error) {
      if (error instanceof ErrorCalendar) return respuestaErrorCalendar(res, error, 'reprogramar');
      throw error;
    }

    try {
      await getPool().query(
        `UPDATE reservas
         SET fecha = ?, hora = ?, duracionMinutos = ?, participantes = ?, meetUrl = COALESCE(?, meetUrl),
             calendarUrl = COALESCE(?, calendarUrl), estado = 'Reprogramada',
             reprogramaciones = reprogramaciones + 1, actualizadoPor = ?
         WHERE solicitudId = ?`,
        [
          fecha, hora, duracionMinutos, JSON.stringify(participantes), evento.meetUrl, evento.calendarUrl,
          req.usuario?.id ?? null, solicitud.id,
        ]
      );
    } catch (error) {
      // Si la base de datos no guardó el cambio, el evento vuelve a su horario anterior
      await reprogramarEvento(anterior.eventoId, {
        fecha: anterior.fecha,
        hora: anterior.hora,
        duracionMinutos: anterior.duracionMinutos,
        invitados: invitadosDe(anterior.participantes),
      }).catch((errorReversion) =>
        console.error('No se pudo devolver el evento de Google Calendar a su horario anterior:', errorReversion)
      );
      throw error;
    }

    return res.json({
      mensaje: 'Entrevista reprogramada. Google Calendar avisó del cambio a los participantes.',
      reserva: await cargarReserva(solicitud.id),
    });
  } catch (error) {
    console.error('Error al reprogramar la entrevista:', error);
    return res.status(500).json({ error: 'Error al reprogramar la entrevista.' });
  }
};
