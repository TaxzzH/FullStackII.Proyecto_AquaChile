import { getPool } from '../config/db.js';
import { DATOS_EXCLUIDOS, construirDatosParaIA } from '../services/datosParaIA.js';
import { ErrorIA, INSTRUCCIONES_IA, generarGuiaEntrevista } from '../services/gemini.js';

export const ADVERTENCIA_IA =
  'Sugerencias orientativas generadas por IA. No evalúan al postulante ni deciden su contratación o descarte: ' +
  'el profesional responsable debe revisarlas, adaptarlas y tomar todas las decisiones.';

// Solo datos del cargo: la consulta ni siquiera trae nombre, contacto, CV ni observaciones
const SELECT_CARGO = `
  SELECT s.id, s.cargo, s.familiaCargo, s.evaluador,
         o.cargo AS cargoOferta, o.descripcion, o.funciones, o.requisitos
  FROM solicitudes s
  LEFT JOIN postulaciones p ON p.solicitudId = s.id
  LEFT JOIN ofertas o ON o.id = p.ofertaId
  WHERE s.id = ?
`;

/**
 * POST /api/solicitudes/:id/ia/entrevista
 * Devuelve una guía de entrevista orientativa y la información de transparencia que exige la rúbrica.
 */
export const sugerirGuiaEntrevista = async (req, res) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) {
      return res.status(400).json({ error: 'El identificador de solicitud no es válido.' });
    }

    const [filas] = await getPool().query(SELECT_CARGO, [req.params.id]);
    if (filas.length === 0) return res.status(404).json({ error: 'Solicitud no encontrada.' });

    const solicitud = filas[0];
    if (req.usuario?.rol === 'Evaluador' && solicitud.evaluador !== req.usuario.nombre) {
      return res.status(403).json({ error: 'Solo el evaluador asignado puede usar el asistente en esta solicitud.' });
    }

    const preparado = construirDatosParaIA(solicitud, req.body?.antecedentes);
    if (preparado.error) return res.status(400).json({ error: preparado.error });

    const { modelo, ...guia } = await generarGuiaEntrevista(preparado.datosEnviados);

    return res.json({
      ...guia,
      advertencia: ADVERTENCIA_IA,
      transparencia: {
        modelo,
        generadoEn: new Date().toISOString(),
        datosEnviados: preparado.datosEnviados,
        datosEliminados: preparado.datosEliminados,
        datosExcluidos: DATOS_EXCLUIDOS,
        instrucciones: INSTRUCCIONES_IA,
      },
    });
  } catch (error) {
    if (error instanceof ErrorIA) return res.status(error.status).json({ error: error.message });
    console.error('Error en el asistente de IA:', error);
    return res.status(500).json({ error: 'Error al generar la guía de entrevista.' });
  }
};
