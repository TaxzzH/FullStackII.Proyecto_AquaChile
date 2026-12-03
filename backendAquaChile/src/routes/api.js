import { Router } from 'express';
import { login, perfil } from '../controllers/authController.js';
import { descargarCV } from '../controllers/archivoController.js';
import { sugerirGuiaEntrevista } from '../controllers/iaController.js';
import {
  actualizarOferta,
  crearOferta,
  eliminarOferta,
  listarOfertas,
  listarOfertasPublicadas,
  obtenerOferta,
  obtenerOfertaPublicada,
} from '../controllers/ofertaController.js';
import {
  actualizarCandidato,
  crearCandidato,
  crearPostulacion,
  crearSolicitud,
  evaluarSolicitud,
  iniciarEvaluacion,
  obtenerCandidatos,
  obtenerEstadisticas,
  obtenerSolicitud,
  obtenerSolicitudes,
  resetearDatos,
} from '../controllers/postulacionController.js';
import { autenticarJWT, requerirRol } from '../middlewares/authMiddleware.js';
import { procesarCV } from '../middlewares/subidaCV.js';

const router = Router();

// Autenticación JWT (público: login; protegido: perfil)
router.post('/auth/login', login);
router.get('/auth/me', autenticarJWT, perfil);

// Ofertas públicas y administración interna
router.get('/ofertas/publicadas', listarOfertasPublicadas);
router.get('/ofertas/publicadas/:id', obtenerOfertaPublicada);
router.get('/ofertas', autenticarJWT, requerirRol('Administrador', 'Analista'), listarOfertas);
router.get('/ofertas/:id', autenticarJWT, requerirRol('Administrador', 'Analista'), obtenerOferta);
router.post('/ofertas', autenticarJWT, requerirRol('Administrador', 'Analista'), crearOferta);
router.put('/ofertas/:id', autenticarJWT, requerirRol('Administrador', 'Analista'), actualizarOferta);
router.delete('/ofertas/:id', autenticarJWT, requerirRol('Administrador', 'Analista'), eliminarOferta);

// Formulario público: candidato, solicitud, postulación y CV quedan vinculados
router.post('/postulaciones', procesarCV, crearPostulacion);

// Candidatos (protegido por JWT y rol)
router.get('/candidatos', autenticarJWT, obtenerCandidatos);
router.post('/candidatos', autenticarJWT, requerirRol('Administrador', 'Analista'), crearCandidato);
router.put('/candidatos/:id', autenticarJWT, requerirRol('Administrador', 'Analista'), actualizarCandidato);

// Solicitudes y evaluaciones (GET /solicitudes admite ?estado=En proceso)
router.get('/solicitudes', autenticarJWT, obtenerSolicitudes);
router.get('/solicitudes/:id/cv', autenticarJWT, descargarCV);
router.post('/solicitudes', autenticarJWT, requerirRol('Administrador', 'Analista'), crearSolicitud);
router.get('/solicitudes/:id', autenticarJWT, obtenerSolicitud);
router.patch('/solicitudes/:id/iniciar', autenticarJWT, requerirRol('Administrador', 'Evaluador'), iniciarEvaluacion);
router.patch('/solicitudes/:id/evaluar', autenticarJWT, requerirRol('Administrador', 'Evaluador'), evaluarSolicitud);

// Asistente de IA (Gemini): guía de entrevista orientativa, sin datos del postulante
router.post(
  '/solicitudes/:id/ia/entrevista',
  autenticarJWT,
  requerirRol('Administrador', 'Analista', 'Evaluador'),
  sugerirGuiaEntrevista
);

// Dashboard y datos de prueba
router.get('/estadisticas', autenticarJWT, obtenerEstadisticas);
router.post('/reset', autenticarJWT, requerirRol('Administrador'), resetearDatos);

export default router;
