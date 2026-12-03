import { basename } from 'node:path';
import { getPool } from '../config/db.js';
import { obtenerRutaCV } from '../services/archivoCV.js';

const puedeAccederATodosLosCV = (rol) => rol === 'Administrador' || rol === 'Analista';

export const descargarCV = async (req, res) => {
  try {
    const rol = req.usuario?.rol;
    if (!puedeAccederATodosLosCV(rol) && rol !== 'Evaluador') {
      return res.status(403).json({ error: 'Tu rol no tiene permiso para descargar CV.' });
    }

    const [filas] = await getPool().query(
      `SELECT p.cvRuta, p.cvNombreOriginal, p.cvMimeType, s.evaluador
       FROM postulaciones p
       JOIN solicitudes s ON s.id = p.solicitudId
       WHERE s.id = ?`,
      [req.params.id]
    );
    if (filas.length === 0 || !filas[0].cvRuta) {
      return res.status(404).json({ error: 'No hay un CV asociado a esta solicitud.' });
    }

    const solicitud = filas[0];
    if (!puedeAccederATodosLosCV(rol)) {
      if (solicitud.evaluador !== req.usuario.nombre) {
        return res.status(403).json({ error: 'Solo el evaluador asignado puede descargar este CV.' });
      }
    }

    const ruta = obtenerRutaCV(solicitud.cvRuta);
    const nombre = basename(String(solicitud.cvNombreOriginal || 'CV').replace(/[\\/]/g, '_'));
    res.setHeader('Content-Type', solicitud.cvMimeType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.download(ruta, nombre, (error) => {
      if (error && res.headersSent) {
        res.destroy(error);
      } else if (error) {
        console.error('Error al descargar CV:', error);
        res.status(error.code === 'ENOENT' ? 404 : 500).json({
          error: error.code === 'ENOENT' ? 'El archivo CV no está disponible.' : 'Error al descargar el CV.',
        });
      }
    });
  } catch (error) {
    console.error('Error al preparar descarga de CV:', error);
    return res.status(500).json({ error: 'Error al preparar la descarga del CV.' });
  }
};
