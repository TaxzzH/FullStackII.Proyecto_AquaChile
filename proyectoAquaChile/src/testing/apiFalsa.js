import { usuarios } from '../data/catalogos';

// Mock de services/api: las pruebas de pantallas usan estos datos en memoria, sin backend ni MySQL
const CANDIDATOS = [
  { id: 1, nombre: 'María González', correo: 'mgonzalez@ejemplo.cl', telefono: '+56 9 1234 5678', cargo: 'Operador de Planta', familiaCargo: 'Operaciones' },
  { id: 2, nombre: 'Carlos Rojas', correo: 'crojas@ejemplo.cl', telefono: '+56 9 8765 4321', cargo: 'Analista de Calidad', familiaCargo: 'Calidad' },
  { id: 3, nombre: 'Andrea Soto', correo: 'asoto@ejemplo.cl', telefono: '+56 9 5555 4444', cargo: 'Jefe de Turno', familiaCargo: 'Operaciones' },
  { id: 4, nombre: 'Felipe Morales', correo: 'fmorales@ejemplo.cl', telefono: '+56 9 3333 2222', cargo: 'Técnico Mantenimiento', familiaCargo: 'Mantenimiento' },
];

const SOLICITUDES = [
  { id: 1, candidatoId: 1, cargo: 'Operador de Planta', familiaCargo: 'Operaciones', fechaSolicitud: '2026-10-20', estado: 'Pendiente', evaluador: 'Juan Pérez', fechaEvaluacion: null, observaciones: null, cvNombreOriginal: 'CV-Maria-Gonzalez-Postulacion-Operador-de-Planta-2026.pdf' },
  { id: 2, candidatoId: 2, cargo: 'Analista de Calidad', familiaCargo: 'Calidad', fechaSolicitud: '2026-10-22', estado: 'Pendiente', evaluador: 'Juan Pérez', fechaEvaluacion: null, observaciones: null },
  { id: 3, candidatoId: 3, cargo: 'Jefe de Turno', familiaCargo: 'Operaciones', fechaSolicitud: '2026-10-18', estado: 'En proceso', evaluador: 'Juan Pérez', fechaEvaluacion: '2026-10-25', observaciones: 'Entrevista técnica completada.' },
  { id: 4, candidatoId: 4, cargo: 'Técnico Mantenimiento', familiaCargo: 'Mantenimiento', fechaSolicitud: '2026-10-15', estado: 'Finalizada', evaluador: 'Juan Pérez', fechaEvaluacion: '2026-10-21', observaciones: 'Aprobado.' },
];

const OFERTAS = [
  {
    id: 1,
    cargo: 'Operador de Planta',
    categoria: 'Operaciones',
    ubicacion: 'Puerto Montt, Región de Los Lagos',
    modalidad: 'Presencial',
    fechaPublicacion: '2026-10-15',
    cupos: 4,
    descripcion: 'Apoyo operativo en planta.',
    funciones: 'Operar maquinaria y registrar controles.',
    requisitos: 'Enseñanza media completa.',
    beneficios: 'Seguro complementario.',
    sueldo: '$750.000 - $850.000 líquido',
    publicada: true,
  },
  {
    id: 2,
    cargo: 'Analista de Calidad',
    categoria: 'Calidad',
    ubicacion: 'Quellón, Chiloé',
    modalidad: 'Presencial',
    fechaPublicacion: '2026-10-18',
    cupos: 2,
    descripcion: 'Control de calidad.',
    funciones: 'Realizar muestreos.',
    requisitos: 'Experiencia en calidad.',
    beneficios: 'Capacitación continua.',
    sueldo: '$1.100.000 líquido',
    publicada: false,
  },
];

let candidatos = [];
let solicitudes = [];
let ofertas = [];
let postulaciones = [];
let usuariosInternos = usuarios.map((usuario) => ({ ...usuario, activo: true }));
let reservas = {};
let sinConexion = false;
let falloAvisoPostulacion = false;
let falloCalendar = false;

export const reiniciarApiFalsa = () => {
  candidatos = CANDIDATOS.map((c) => ({ ...c }));
  solicitudes = SOLICITUDES.map((s) => ({ ...s }));
  ofertas = OFERTAS.map((o) => ({ ...o }));
  postulaciones = [];
  reservas = {};
  usuariosInternos = usuarios.map((usuario) => ({ ...usuario, activo: true }));
  sinConexion = false;
  falloAvisoPostulacion = false;
  falloCalendar = false;
};

export const simularFalloCalendar = () => {
  falloCalendar = true;
};

export const simularSinConexion = () => {
  sinConexion = true;
};

export const restaurarConexion = () => {
  sinConexion = false;
};

export const simularFalloAvisoPostulacion = () => {
  falloAvisoPostulacion = true;
};

const responder = async (obtener) => {
  if (sinConexion) throw new Error('No se pudo conectar con el servidor.');
  return obtener();
};

const conCandidato = (s) => {
  const c = candidatos.find((x) => x.id === s.candidatoId);
  return { ...s, nombreCandidato: c.nombre, correo: c.correo, telefono: c.telefono };
};

const siguienteId = (lista) => Math.max(0, ...lista.map((x) => x.id)) + 1;

export const obtenerCandidatos = () => responder(() => candidatos.map((c) => ({ ...c })));

export const crearCandidato = (datos) =>
  responder(() => {
    if (candidatos.some((c) => c.correo === datos.correo)) throw new Error('Correo repetido en el servidor.');
    const id = siguienteId(candidatos);
    candidatos.push({ ...datos, id });
    return { id };
  });

export const actualizarCandidato = (id, datos) =>
  responder(() => {
    candidatos = candidatos.map((c) => (c.id === id ? { ...c, ...datos } : c));
    return { success: true };
  });

const valorPostulacion = (datos, campo) =>
  typeof FormData !== 'undefined' && datos instanceof FormData ? datos.get(campo) : datos[campo];

export const enviarPostulacion = (datos) =>
  responder(() => {
    const ofertaId = Number(valorPostulacion(datos, 'ofertaId'));
    const oferta = ofertas.find((o) => o.id === ofertaId && o.publicada);
    if (!oferta) throw new Error('La oferta no existe o ya no está publicada.');
    const correo = String(valorPostulacion(datos, 'correo') ?? '').toLowerCase();
    const candidatoExistente = candidatos.find((c) => c.correo.toLowerCase() === correo);
    const candidatoId = candidatoExistente?.id ?? siguienteId(candidatos);
    const duplicada = postulaciones.some((p) => p.ofertaId === ofertaId && p.candidatoId === candidatoId);
    if (duplicada) throw new Error('Ya existe una postulación tuya para esta oferta.');

    const cv = valorPostulacion(datos, 'cv');
    const candidato = {
      id: candidatoId,
      nombre: valorPostulacion(datos, 'nombre'),
      correo,
      telefono: valorPostulacion(datos, 'telefono'),
      cargo: oferta.cargo,
      familiaCargo: oferta.categoria,
    };
    if (candidatoExistente) {
      Object.assign(candidatoExistente, candidato);
    } else {
      candidatos.push(candidato);
    }

    const solicitudId = siguienteId(solicitudes);
    const postulacionId = siguienteId(postulaciones);
    solicitudes.push({
      id: solicitudId,
      candidatoId,
      cargo: oferta.cargo,
      familiaCargo: oferta.categoria,
      fechaSolicitud: '2026-11-02',
      estado: 'Pendiente',
      evaluador: usuarios
        .filter((usuario) => usuario.rol === 'Evaluador')
        .map((usuario) => ({
          ...usuario,
          solicitudesAsignadas: solicitudes.filter((solicitud) => solicitud.evaluador === usuario.nombre).length,
        }))
        .sort((a, b) => a.solicitudesAsignadas - b.solicitudesAsignadas || a.id - b.id)[0].nombre,
      fechaEvaluacion: null,
      observaciones: null,
      postulacionId,
      cvNombreOriginal: cv?.name ?? null,
      ofertaId,
    });
    postulaciones.push({ id: postulacionId, ofertaId, candidatoId, solicitudId });
    return {
      candidatoId,
      solicitudId,
      postulacionId,
      notificacion: { enviada: !falloAvisoPostulacion },
    };
  });

export const obtenerOfertasPublicadas = () => responder(() => ofertas.filter((o) => o.publicada).map((o) => ({ ...o })));

export const obtenerOfertaPublicada = (id) =>
  responder(() => {
    const oferta = ofertas.find((o) => o.id === Number(id) && o.publicada);
    if (!oferta) throw new Error('Oferta no encontrada.');
    return { ...oferta };
  });

export const obtenerOfertas = () => responder(() => ofertas.map((o) => ({ ...o })));

export const obtenerOferta = (id) =>
  responder(() => {
    const oferta = ofertas.find((o) => o.id === Number(id));
    if (!oferta) throw new Error('Oferta no encontrada.');
    return { ...oferta };
  });

export const crearOferta = (datos) =>
  responder(() => {
    const id = siguienteId(ofertas);
    ofertas.push({ ...datos, id });
    return { id };
  });

export const actualizarOferta = (id, datos) =>
  responder(() => {
    ofertas = ofertas.map((o) => (o.id === Number(id) ? { ...o, ...datos } : o));
    return { success: true };
  });

export const eliminarOferta = (id) =>
  responder(() => {
    if (postulaciones.some((p) => p.ofertaId === Number(id))) {
      throw new Error('La oferta tiene postulaciones asociadas. Despublícala para conservar su historial.');
    }
    ofertas = ofertas.filter((o) => o.id !== Number(id));
    return { success: true };
  });

export const obtenerSolicitudes = () => responder(() => solicitudes.map(conCandidato));

export const obtenerSolicitud = (id) =>
  responder(() => {
    const solicitud = solicitudes.find((s) => s.id === Number(id));
    if (!solicitud) throw new Error('Solicitud no encontrada.');
    return conCandidato(solicitud);
  });

export const descargarCV = () => responder(() => new Blob(['%PDF-1.4 test']));

// Respuesta fija del asistente de IA: las pruebas nunca llaman a Gemini
export const sugerirGuiaEntrevista = (id, antecedentes) =>
  responder(() => {
    const solicitud = solicitudes.find((s) => s.id === Number(id));
    if (!solicitud) throw new Error('Solicitud no encontrada.');
    const datosEnviados = { cargo: solicitud.cargo, familiaCargo: solicitud.familiaCargo };
    if (antecedentes?.trim()) datosEnviados.antecedentesAnonimizados = antecedentes.trim();
    return {
      resumenCargo: `Cargo de ${solicitud.cargo} en el área de ${solicitud.familiaCargo}.`,
      criterios: [{ nombre: 'Trabajo en equipo', motivo: 'La oferta menciona coordinación con otras áreas.' }],
      preguntas: [
        {
          pregunta: 'Cuéntame de una vez en que resolviste un problema junto a tu equipo.',
          criterio: 'Trabajo en equipo',
          queObservar: 'Rol que asumió y resultado concreto.',
        },
        {
          pregunta: '¿Cómo priorizas tus tareas cuando hay urgencias?',
          criterio: 'Organización',
          queObservar: 'Criterios claros de prioridad.',
        },
      ],
      alertas: ['La oferta no detalla el turno.'],
      advertencia: 'Sugerencias orientativas generadas por IA. No deciden la contratación ni el descarte.',
      transparencia: {
        modelo: 'gemini-3.5-flash',
        generadoEn: '2026-12-03T15:00:00.000Z',
        datosEnviados,
        datosEliminados: [],
        datosExcluidos: ['Nombre del postulante', 'Correo y teléfono', 'Archivo CV'],
        instrucciones: ['No decides contrataciones ni descartes.'],
      },
    };
  });

export const crearSolicitud = (datos) =>
  responder(() => {
    const id = siguienteId(solicitudes);
    solicitudes.push({ ...datos, id, estado: 'Pendiente', fechaEvaluacion: null });
    return { id };
  });

// Entrevistas: imita al backend sin llamar a Google Calendar
const aliasDePrueba = (correo) =>
  /@(aquachile\.cl|ejemplo\.cl)$/.test(correo) ? `proyecto.demo+${correo.split('@')[0].replace(/[^a-z0-9]/g, '')}@gmail.com` : correo;

const participantesDe = (id, datos) => {
  const solicitud = conCandidato(solicitudes.find((s) => s.id === Number(id)));
  const evaluador = usuarios.find((u) => u.nombre === solicitud.evaluador);
  const lista = [];
  if (datos.invitarCandidato) lista.push({ rol: 'Candidato', nombre: solicitud.nombreCandidato, correo: solicitud.correo });
  if (datos.invitarEvaluador) lista.push({ rol: 'Evaluador', nombre: solicitud.evaluador, correo: evaluador.correo });
  for (const correo of datos.correosAdicionales) lista.push({ rol: 'Invitado', nombre: null, correo });
  return lista.map((p) => ({ ...p, invitadoComo: aliasDePrueba(p.correo) }));
};

export const obtenerReserva = (id) => responder(() => ({ reserva: reservas[Number(id)] ?? null }));

export const agendarEntrevista = (id, datos) =>
  responder(() => {
    if (falloCalendar) throw new Error('Google Calendar no respondió correctamente: Invalid Credentials');
    reservas[Number(id)] = {
      id: 1,
      solicitudId: Number(id),
      eventoId: 'evento-prueba',
      fecha: datos.fecha,
      hora: datos.hora,
      duracionMinutos: datos.duracionMinutos,
      participantes: participantesDe(id, datos),
      meetUrl: 'https://meet.google.com/abc-defg-hij',
      calendarUrl: 'https://calendar.google.com/evento-prueba',
      estado: 'Agendada',
      reprogramaciones: 0,
      actualizadoEn: '2026-12-16 18:05',
    };
    return { mensaje: 'Entrevista agendada en Google Calendar. Las invitaciones fueron enviadas.', reserva: reservas[Number(id)] };
  });

export const reprogramarEntrevista = (id, datos) =>
  responder(() => {
    const anterior = reservas[Number(id)];
    reservas[Number(id)] = {
      ...anterior,
      fecha: datos.fecha,
      hora: datos.hora,
      duracionMinutos: datos.duracionMinutos,
      participantes: participantesDe(id, datos),
      estado: 'Reprogramada',
      reprogramaciones: anterior.reprogramaciones + 1,
    };
    return { mensaje: 'Entrevista reprogramada. Google Calendar avisó del cambio a los participantes.', reserva: reservas[Number(id)] };
  });

const actualizar = (id, cambios) => {
  solicitudes = solicitudes.map((s) => (s.id === id ? { ...s, ...cambios } : s));
  return { success: true };
};

export const iniciarEvaluacion = (id) => responder(() => actualizar(id, { estado: 'En proceso' }));

export const evaluarSolicitud = (id, datos) => responder(() => actualizar(id, datos));

export const obtenerEstadisticas = () =>
  responder(() => {
    const contar = (estado) => solicitudes.filter((s) => s.estado === estado).length;
    return {
      candidatos: candidatos.length,
      pendientes: contar('Pendiente'),
      enProceso: contar('En proceso'),
      finalizadas: contar('Finalizada'),
      rechazadas: contar('Rechazada'),
      total: solicitudes.length,
    };
  });

export const iniciarSesionApi = (correo, password) =>
  responder(() => {
    const u = usuarios.find((x) => x.correo === correo);
    if (!u || password !== 'AquaChile2026!') throw new Error('Credenciales inválidas.');
    return { token: `jwt-falso-${u.id}`, usuario: u };
  });

export const obtenerPerfil = () => responder(() => ({ usuario: usuarios[0] }));

export const obtenerUsuarios = () => responder(() => usuariosInternos.map((usuario) => ({ ...usuario })));
export const obtenerUsuariosDemo = () =>
  responder(() =>
    usuariosInternos
      .filter((usuario) => usuario.activo && usuarios.some((usuarioDemo) => usuarioDemo.correo === usuario.correo))
      .map(({ id, nombre, correo, rol }) => ({ id, nombre, correo, rol }))
  );

export const crearUsuario = (datos) =>
  responder(() => {
    const correo = datos.correo.trim().toLowerCase();
    if (usuariosInternos.some((usuario) => usuario.correo.toLowerCase() === correo)) {
      throw new Error('Ya existe un usuario registrado con ese correo.');
    }
    const id = Math.max(0, ...usuariosInternos.map((usuario) => usuario.id)) + 1;
    usuariosInternos.push({ id, ...datos, correo, activo: true });
    return { success: true, id };
  });

export const actualizarUsuario = (id, datos) =>
  responder(() => {
    usuariosInternos = usuariosInternos.map((usuario) =>
      usuario.id === Number(id) ? { ...usuario, ...datos } : usuario
    );
    return { success: true };
  });

export const eliminarUsuario = (id) =>
  responder(() => {
    usuariosInternos = usuariosInternos.filter((usuario) => usuario.id !== Number(id));
    return { success: true };
  });

export const resetearDatosBD = () =>
  responder(() => {
    reiniciarApiFalsa();
    return { success: true };
  });
