import { getPool, restaurarDatosIniciales } from '../config/db.js';
import { eliminarCV, guardarCV } from '../services/archivoCV.js';
import { seleccionarEvaluadorMenosCargado } from '../services/asignacionEvaluador.js';
import { enviarRegistroPostulacion } from '../services/notificacionPostulacion.js';
import { validarContenidoCV } from '../middlewares/subidaCV.js';

const LOCK_ASIGNACION_EVALUADOR = 'aquachile:asignacion_evaluador_postulacion';
const SELECT_SOLICITUD = `
  SELECT
    s.id,
    s.candidatoId,
    c.nombre AS nombreCandidato,
    c.correo,
    c.telefono,
    s.cargo,
    s.familiaCargo,
    DATE_FORMAT(s.fechaSolicitud, '%Y-%m-%d') AS fechaSolicitud,
    s.estado,
    s.evaluador,
    DATE_FORMAT(s.fechaEvaluacion, '%Y-%m-%d') AS fechaEvaluacion,
    s.observaciones,
    p.id AS postulacionId,
    p.cvNombreOriginal,
    o.id AS ofertaId,
    o.cargo AS cargoOferta
  FROM solicitudes s
  JOIN candidatos c ON s.candidatoId = c.id
  LEFT JOIN postulaciones p ON p.solicitudId = s.id
  LEFT JOIN ofertas o ON p.ofertaId = o.id
`;

// Fecha de hoy según el reloj local del servidor, en formato AAAA-MM-DD
const hoyISO = () => {
  const ahora = new Date();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${ahora.getFullYear()}-${mes}-${dia}`;
};

const texto = (valor) => String(valor ?? '').trim();

// Mismas reglas del formulario: el servidor no confía solo en la validación del navegador
const errorCandidato = (datos) => {
  const { nombre, correo, telefono, cargo, familiaCargo } = datos;
  if (!texto(nombre) || !texto(correo) || !texto(telefono) || !texto(cargo) || !texto(familiaCargo)) {
    return 'Todos los campos son obligatorios: nombre, correo, telefono, cargo y familiaCargo.';
  }
  if (texto(nombre).length < 3) return 'El nombre debe tener al menos 3 caracteres.';
  if (!/^\S+@\S+\.\S+$/.test(texto(correo))) return 'El correo electrónico no es válido.';
  if (!/^(\+?56)?\s?9\s?\d{4}\s?\d{4}$/.test(texto(telefono))) return 'El teléfono debe ser un celular chileno.';
  return null;
};

const valoresCandidato = (datos) => [
  texto(datos.nombre),
  texto(datos.correo).toLowerCase(),
  texto(datos.telefono),
  texto(datos.cargo),
  texto(datos.familiaCargo),
];

const MENSAJE_CORREO_REPETIDO = 'Ya existe un candidato registrado con este correo electrónico.';

// ==========================================
// 1. CREAR UNA NUEVA POSTULACIÓN (Formulario Público)
// ==========================================
// Registra al candidato y le genera una solicitud en estado "Pendiente".
export const crearPostulacion = async (req, res) => {
  const archivo = req.file;
  const datos = {
    nombre: req.body?.nombre,
    correo: req.body?.correo,
    telefono: req.body?.telefono,
  };
  if (!texto(datos.nombre) || !texto(datos.correo) || !texto(datos.telefono)) {
    return res.status(400).json({ error: 'Nombre, correo y teléfono son obligatorios.' });
  }
  if (texto(datos.nombre).length < 3) {
    return res.status(400).json({ error: 'El nombre debe tener al menos 3 caracteres.' });
  }
  if (!/^\S+@\S+\.\S+$/.test(texto(datos.correo))) {
    return res.status(400).json({ error: 'El correo electrónico no es válido.' });
  }
  if (!/^(\+?56)?\s?9\s?\d{4}\s?\d{4}$/.test(texto(datos.telefono))) {
    return res.status(400).json({ error: 'El teléfono debe ser un celular chileno.' });
  }
  if (!archivo) return res.status(400).json({ error: 'Debes adjuntar tu CV.' });
  if (!validarContenidoCV(archivo)) {
    return res.status(400).json({ error: 'El contenido del archivo no coincide con un PDF, DOC o DOCX válido.' });
  }

  const ofertaId = Number(req.body?.ofertaId);
  if (!Number.isInteger(ofertaId) || ofertaId < 1) {
    return res.status(400).json({ error: 'Debes seleccionar una oferta válida.' });
  }

  let conexion;
  let carpetaCV;
  let bloqueoAsignacionAdquirido = false;
  try {
    conexion = await getPool().getConnection();
    const [bloqueos] = await conexion.query(
      'SELECT GET_LOCK(?, 10) AS adquirido',
      [LOCK_ASIGNACION_EVALUADOR]
    );
    if (Number(bloqueos[0]?.adquirido) !== 1) {
      return res.status(503).json({
        error: 'No se pudo asignar un Evaluador en este momento. Intenta enviar la postulación nuevamente.',
      });
    }
    bloqueoAsignacionAdquirido = true;
    await conexion.beginTransaction();
    const [ofertas] = await conexion.query(
      'SELECT id, cargo, categoria FROM ofertas WHERE id = ? AND publicada = TRUE FOR UPDATE',
      [ofertaId]
    );

    if (ofertas.length === 0) {
      await conexion.rollback();
      return res.status(404).json({ error: 'La oferta no existe o ya no está publicada.' });
    }

    const oferta = ofertas[0];
    const datosCandidato = {
      ...datos,
      cargo: oferta.cargo,
      familiaCargo: oferta.categoria,
    };
    const error = errorCandidato(datosCandidato);
    if (error) {
      await conexion.rollback();
      return res.status(400).json({ error });
    }

    const [candidatosExistentes] = await conexion.query(
      'SELECT id FROM candidatos WHERE correo = ? FOR UPDATE',
      [texto(datosCandidato.correo).toLowerCase()]
    );
    let candidatoId;
    if (candidatosExistentes.length > 0) {
      candidatoId = candidatosExistentes[0].id;
      await conexion.query(
        'UPDATE candidatos SET nombre = ?, telefono = ?, cargo = ?, familiaCargo = ? WHERE id = ?',
        [
          texto(datosCandidato.nombre),
          texto(datosCandidato.telefono),
          texto(oferta.cargo),
          texto(oferta.categoria),
          candidatoId,
        ]
      );
    } else {
      const [candidatoRes] = await conexion.query(
        'INSERT INTO candidatos (nombre, correo, telefono, cargo, familiaCargo) VALUES (?, ?, ?, ?, ?)',
        valoresCandidato(datosCandidato)
      );
      candidatoId = candidatoRes.insertId;
    }

    const [postulacionesExistentes] = await conexion.query(
      'SELECT id FROM postulaciones WHERE ofertaId = ? AND candidatoId = ? FOR UPDATE',
      [oferta.id, candidatoId]
    );
    if (postulacionesExistentes.length > 0) {
      await conexion.rollback();
      return res.status(409).json({ error: 'Ya existe una postulación tuya para esta oferta.' });
    }

    const [evaluadores] = await conexion.query(
      `SELECT u.id, u.nombre, COUNT(s.id) AS solicitudesAsignadas
       FROM usuarios u
       LEFT JOIN solicitudes s ON s.evaluador = u.nombre
       WHERE u.rol = 'Evaluador' AND u.activo = TRUE
       GROUP BY u.id, u.nombre
       ORDER BY solicitudesAsignadas ASC, u.id ASC`
    );
    const evaluador = seleccionarEvaluadorMenosCargado(evaluadores);
    if (!evaluador) {
      await conexion.rollback();
      return res.status(503).json({
        error: 'No hay Evaluadores activos disponibles para recibir esta solicitud.',
      });
    }

    const [solicitudRes] = await conexion.query(
      'INSERT INTO solicitudes (candidatoId, cargo, familiaCargo, fechaSolicitud, estado, evaluador) VALUES (?, ?, ?, ?, ?, ?)',
      [candidatoId, texto(oferta.cargo), texto(oferta.categoria), hoyISO(), 'Pendiente', evaluador]
    );

    const almacenado = await guardarCV({
      archivo,
      nombrePostulante: texto(datosCandidato.nombre),
    });
    carpetaCV = almacenado.carpetaUnica;

    const [postulacionRes] = await conexion.query(
      `INSERT INTO postulaciones
        (ofertaId, candidatoId, solicitudId, carpetaUnica, cvNombreOriginal, cvRuta, cvMimeType, cvTamano, fechaPostulacion)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        oferta.id,
        candidatoId,
        solicitudRes.insertId,
        almacenado.carpetaUnica,
        texto(archivo.originalname).slice(0, 255),
        almacenado.rutaRelativa,
        archivo.mimetype,
        archivo.size,
        hoyISO(),
      ]
    );
    await conexion.commit();

    if (bloqueoAsignacionAdquirido) {
      try {
        await conexion.query('SELECT RELEASE_LOCK(?)', [LOCK_ASIGNACION_EVALUADOR]);
        bloqueoAsignacionAdquirido = false;
        conexion.release();
        conexion = null;
      } catch (error) {
        console.error('Error al liberar el bloqueo de asignación antes de notificar:', error);
      }
    }

    let notificacion;
    try {
      notificacion = await enviarRegistroPostulacion({
        nombre: texto(datosCandidato.nombre),
        correo: texto(datosCandidato.correo).toLowerCase(),
        telefono: texto(datosCandidato.telefono),
        cargo: texto(oferta.cargo),
        evaluador,
        fecha: hoyISO(),
        solicitudId: solicitudRes.insertId,
        postulacionId: postulacionRes.insertId,
      });
    } catch (error) {
      notificacion = { enviada: false, error: error.message };
    }
    if (notificacion.enviada) {
      console.info(`Registro de postulación enviado por Resend (id ${notificacion.id}).`);
    } else {
      console.error('La postulación se registró, pero no se pudo enviar el aviso por Resend:', notificacion.error);
    }

    return res.status(201).json({
      success: true,
      mensaje: '¡Postulación enviada con éxito!',
      candidatoId,
      solicitudId: solicitudRes.insertId,
      postulacionId: postulacionRes.insertId,
      notificacion: { enviada: notificacion.enviada },
    });
  } catch (error) {
    if (conexion) {
      try {
        await conexion.rollback();
      } catch (rollbackError) {
        console.error('Error al revertir la postulación:', rollbackError);
      }
    }
    if (carpetaCV) {
      try {
        await eliminarCV(carpetaCV);
      } catch (limpiezaError) {
        console.error('Error al eliminar un CV de una postulación fallida:', limpiezaError);
      }
    }
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe una postulación registrada con este correo electrónico.' });
    }
    console.error('Error al crear postulación:', error);
    return res.status(500).json({ error: 'Ocurrió un error en el servidor al registrar la postulación.' });
  } finally {
    if (conexion && bloqueoAsignacionAdquirido) {
      try {
        await conexion.query('SELECT RELEASE_LOCK(?)', [LOCK_ASIGNACION_EVALUADOR]);
      } catch (error) {
        console.error('Error al liberar el bloqueo de asignación de Evaluador:', error);
      }
    }
    conexion?.release();
  }
};

// ==========================================
// 2. CANDIDATOS
// ==========================================
export const obtenerCandidatos = async (req, res) => {
  try {
    const [candidatos] = await getPool().query(
      'SELECT id, nombre, correo, telefono, cargo, familiaCargo FROM candidatos ORDER BY id'
    );
    return res.json(candidatos);
  } catch (error) {
    console.error('Error al obtener candidatos:', error);
    return res.status(500).json({ error: 'Error al consultar candidatos en la base de datos.' });
  }
};

export const crearCandidato = async (req, res) => {
  try {
    const error = errorCandidato(req.body);
    if (error) return res.status(400).json({ error });

    const [resultado] = await getPool().query(
      'INSERT INTO candidatos (nombre, correo, telefono, cargo, familiaCargo) VALUES (?, ?, ?, ?, ?)',
      valoresCandidato(req.body)
    );
    return res.status(201).json({ success: true, id: resultado.insertId });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: MENSAJE_CORREO_REPETIDO });
    console.error('Error al crear candidato:', error);
    return res.status(500).json({ error: 'Error al registrar el candidato.' });
  }
};

export const actualizarCandidato = async (req, res) => {
  try {
    const error = errorCandidato(req.body);
    if (error) return res.status(400).json({ error });

    const [resultado] = await getPool().query(
      'UPDATE candidatos SET nombre = ?, correo = ?, telefono = ?, cargo = ?, familiaCargo = ? WHERE id = ?',
      [...valoresCandidato(req.body), req.params.id]
    );
    if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Candidato no encontrado.' });

    return res.json({ success: true });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: MENSAJE_CORREO_REPETIDO });
    console.error('Error al actualizar candidato:', error);
    return res.status(500).json({ error: 'Error al actualizar el candidato.' });
  }
};

// ==========================================
// 3. SOLICITUDES
// ==========================================
export const obtenerSolicitudes = async (req, res) => {
  try {
    const { estado } = req.query;
    const condiciones = [];
    const params = [];
    let query = SELECT_SOLICITUD;

    if (estado) {
      condiciones.push('s.estado = ?');
      params.push(estado);
    }
    if (req.usuario?.rol === 'Evaluador') {
      condiciones.push('s.evaluador = ?');
      params.push(req.usuario.nombre);
    }
    if (condiciones.length > 0) {
      query += ` WHERE ${condiciones.join(' AND ')}`;
    }
    query += ' ORDER BY s.id DESC';

    const [solicitudes] = await getPool().query(query, params);
    return res.json(solicitudes);
  } catch (error) {
    console.error('Error al obtener solicitudes:', error);
    return res.status(500).json({ error: 'Error al consultar las solicitudes.' });
  }
};

export const obtenerSolicitud = async (req, res) => {
  try {
    const [filas] = await getPool().query(`${SELECT_SOLICITUD} WHERE s.id = ?`, [req.params.id]);
    if (filas.length === 0) return res.status(404).json({ error: 'Solicitud no encontrada.' });
    if (req.usuario?.rol === 'Evaluador' && filas[0].evaluador !== req.usuario.nombre) {
      return res.status(403).json({ error: 'Solo puedes consultar solicitudes asignadas a ti.' });
    }

    return res.json(filas[0]);
  } catch (error) {
    console.error('Error al obtener solicitud:', error);
    return res.status(500).json({ error: 'Error al consultar la solicitud.' });
  }
};

export const crearSolicitud = async (req, res) => {
  try {
    const { candidatoId, cargo, familiaCargo, fechaSolicitud, evaluador, observaciones } = req.body;

    if (!candidatoId || !texto(cargo) || !texto(familiaCargo) || !texto(fechaSolicitud) || !texto(evaluador)) {
      return res.status(400).json({
        error: 'Todos los campos son obligatorios: candidatoId, cargo, familiaCargo, fechaSolicitud y evaluador.',
      });
    }
    if (fechaSolicitud > hoyISO()) {
      return res.status(400).json({ error: 'La fecha de solicitud no puede ser futura.' });
    }

    const [resultado] = await getPool().query(
      'INSERT INTO solicitudes (candidatoId, cargo, familiaCargo, fechaSolicitud, estado, evaluador, observaciones) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [candidatoId, texto(cargo), texto(familiaCargo), fechaSolicitud, 'Pendiente', texto(evaluador), texto(observaciones) || null]
    );
    return res.status(201).json({ success: true, id: resultado.insertId });
  } catch (error) {
    if (error.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'El candidato no existe.' });
    console.error('Error al crear solicitud:', error);
    return res.status(500).json({ error: 'Error al crear la solicitud.' });
  }
};

// ==========================================
// 4. INICIAR EVALUACIÓN (de Pendiente -> En proceso)
// ==========================================
export const iniciarEvaluacion = async (req, res) => {
  try {
    const { id } = req.params;
    const pool = getPool();

    const [existentes] = await pool.query('SELECT estado, evaluador FROM solicitudes WHERE id = ?', [id]);
    if (existentes.length === 0) {
      return res.status(404).json({ error: 'Solicitud no encontrada.' });
    }
    if (req.usuario?.rol === 'Evaluador' && existentes[0].evaluador !== req.usuario.nombre) {
      return res.status(403).json({ error: 'Solo el evaluador asignado puede iniciar esta evaluación.' });
    }

    // Solo una solicitud Pendiente puede iniciarse: así una finalizada no vuelve atrás
    const [resultado] = await pool.query(
      "UPDATE solicitudes SET estado = 'En proceso' WHERE id = ? AND estado = 'Pendiente'",
      [id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(409).json({ error: `La solicitud ya está en estado "${existentes[0].estado}".` });
    }

    return res.json({ success: true, mensaje: 'Evaluación iniciada exitosamente.' });
  } catch (error) {
    console.error('Error al iniciar evaluación:', error);
    return res.status(500).json({ error: 'Error al actualizar el estado de la solicitud.' });
  }
};

// ==========================================
// 5. EVALUAR SOLICITUD (En proceso, Finalizada o Rechazada)
// ==========================================
export const evaluarSolicitud = async (req, res) => {
  try {
    const { id } = req.params;
    const { estado, fechaEvaluacion, observaciones, evaluador } = req.body;

    if (!estado || !['Finalizada', 'Rechazada', 'En proceso'].includes(estado)) {
      return res.status(400).json({ error: 'El estado debe ser: En proceso, Finalizada o Rechazada.' });
    }

    if (!fechaEvaluacion) {
      return res.status(400).json({ error: 'La fecha de evaluación es obligatoria.' });
    }

    const esCierre = estado === 'Finalizada' || estado === 'Rechazada';
    if (esCierre && !texto(observaciones)) {
      return res.status(400).json({ error: 'Las observaciones son obligatorias al finalizar o rechazar.' });
    }
    if (esCierre && fechaEvaluacion > hoyISO()) {
      return res.status(400).json({ error: 'Una evaluación cerrada no puede tener fecha futura.' });
    }

    const pool = getPool();
    const [filas] = await pool.query(
      "SELECT DATE_FORMAT(fechaSolicitud, '%Y-%m-%d') AS fechaSolicitud, evaluador FROM solicitudes WHERE id = ?",
      [id]
    );
    if (filas.length === 0) return res.status(404).json({ error: 'Solicitud no encontrada.' });
    if (req.usuario?.rol === 'Evaluador' && filas[0].evaluador !== req.usuario.nombre) {
      return res.status(403).json({ error: 'Solo el evaluador asignado puede evaluar esta solicitud.' });
    }
    if (fechaEvaluacion < filas[0].fechaSolicitud) {
      return res.status(400).json({ error: 'La fecha de evaluación no puede ser anterior a la solicitud.' });
    }

    await pool.query(
      `UPDATE solicitudes
       SET estado = ?, fechaEvaluacion = ?, observaciones = ?, evaluador = COALESCE(?, evaluador)
       WHERE id = ?`,
      [estado, fechaEvaluacion, texto(observaciones), evaluador || null, id]
    );

    return res.json({ success: true, mensaje: `Evaluación guardada como ${estado}.` });
  } catch (error) {
    console.error('Error al evaluar solicitud:', error);
    return res.status(500).json({ error: 'Error al registrar la evaluación en la base de datos.' });
  }
};

// ==========================================
// 6. ESTADÍSTICAS DEL DASHBOARD
// ==========================================
export const obtenerEstadisticas = async (req, res) => {
  try {
    const pool = getPool();
    const [filas] = await pool.query(`
      SELECT
        SUM(CASE WHEN estado = 'Pendiente' THEN 1 ELSE 0 END) AS pendientes,
        SUM(CASE WHEN estado = 'En proceso' THEN 1 ELSE 0 END) AS enProceso,
        SUM(CASE WHEN estado = 'Finalizada' THEN 1 ELSE 0 END) AS finalizadas,
        SUM(CASE WHEN estado = 'Rechazada' THEN 1 ELSE 0 END) AS rechazadas,
        COUNT(*) AS total
      FROM solicitudes
    `);
    const [candidatos] = await pool.query('SELECT COUNT(*) AS total FROM candidatos');

    const stats = filas[0];
    return res.json({
      candidatos: Number(candidatos[0].total),
      pendientes: Number(stats.pendientes) || 0,
      enProceso: Number(stats.enProceso) || 0,
      finalizadas: Number(stats.finalizadas) || 0,
      rechazadas: Number(stats.rechazadas) || 0,
      total: Number(stats.total) || 0,
    });
  } catch (error) {
    console.error('Error al obtener estadísticas:', error);
    return res.status(500).json({ error: 'Error al calcular estadísticas.' });
  }
};

// ==========================================
// 7. RESETEAR A DATOS DE PRUEBA
// ==========================================
export const resetearDatos = async (req, res) => {
  try {
    await restaurarDatosIniciales();
    return res.json({ success: true, mensaje: 'Base de datos restaurada con datos iniciales.' });
  } catch (error) {
    console.error('Error al resetear datos:', error);
    return res.status(500).json({ error: 'Error al resetear datos de prueba.' });
  }
};
