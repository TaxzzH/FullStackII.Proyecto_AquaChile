import { Router } from 'express';
import { login, perfil } from '../controllers/authController.js';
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

const router = Router();

// Autenticación JWT (público: login; protegido: perfil)
router.post('/auth/login', login);
router.get('/auth/me', autenticarJWT, perfil);

// Formulario público: guarda un candidato nuevo y su solicitud "Pendiente"
router.post('/postulaciones', crearPostulacion);

// Candidatos (protegido por JWT y rol)
router.get('/candidatos', autenticarJWT, obtenerCandidatos);
router.post('/candidatos', autenticarJWT, requerirRol('Administrador', 'Analista'), crearCandidato);
router.put('/candidatos/:id', autenticarJWT, requerirRol('Administrador', 'Analista'), actualizarCandidato);

// Solicitudes y evaluaciones (GET /solicitudes admite ?estado=En proceso)
router.get('/solicitudes', autenticarJWT, obtenerSolicitudes);
router.post('/solicitudes', autenticarJWT, requerirRol('Administrador', 'Analista'), crearSolicitud);
router.get('/solicitudes/:id', autenticarJWT, obtenerSolicitud);
router.patch('/solicitudes/:id/iniciar', autenticarJWT, requerirRol('Administrador', 'Evaluador'), iniciarEvaluacion);
router.patch('/solicitudes/:id/evaluar', autenticarJWT, requerirRol('Administrador', 'Evaluador'), evaluarSolicitud);

// Dashboard y datos de prueba
router.get('/estadisticas', autenticarJWT, obtenerEstadisticas);
router.post('/reset', autenticarJWT, requerirRol('Administrador'), resetearDatos);

export default router;
