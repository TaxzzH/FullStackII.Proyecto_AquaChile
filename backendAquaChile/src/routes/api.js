import { Router } from 'express';
import { listarUsuariosDemo, login, perfil } from '../controllers/authController.js';
import { descargarCV } from '../controllers/archivoController.js';
import { sugerirGuiaEntrevista } from '../controllers/iaController.js';
import { actualizarUsuario, crearUsuario, eliminarUsuario, listarUsuarios } from '../controllers/usuariosController.js';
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
import { agendarEntrevista, obtenerReserva, reprogramarEntrevista } from '../controllers/reservaController.js';
import { autenticarJWT, requerirRol } from '../middlewares/authMiddleware.js';
import { procesarCV } from '../middlewares/subidaCV.js';

const router = Router();

// Autenticación JWT (público: login; protegido: perfil)
router.post('/auth/login', login);
router.get('/auth/usuarios-demo', listarUsuariosDemo);
router.get('/auth/me', autenticarJWT, perfil);

// Administración de usuarios y roles: solo Administrador
router.get('/usuarios', autenticarJWT, requerirRol('Administrador'), listarUsuarios);
router.post('/usuarios', autenticarJWT, requerirRol('Administrador'), crearUsuario);
router.patch('/usuarios/:id', autenticarJWT, requerirRol('Administrador'), actualizarUsuario);
router.delete('/usuarios/:id', autenticarJWT, requerirRol('Administrador'), eliminarUsuario);

// Ofertas públicas y administración interna
router.get('/ofertas/publicadas', listarOfertasPublicadas);
router.get('/ofertas/publicadas/:id', obtenerOfertaPublicada);
router.get('/ofertas', autenticarJWT, requerirRol('Jefatura', 'Analista'), listarOfertas);
router.get('/ofertas/:id', autenticarJWT, requerirRol('Jefatura', 'Analista'), obtenerOferta);
router.post('/ofertas', autenticarJWT, requerirRol('Jefatura'), crearOferta);
router.put('/ofertas/:id', autenticarJWT, requerirRol('Jefatura'), actualizarOferta);
router.delete('/ofertas/:id', autenticarJWT, requerirRol('Jefatura'), eliminarOferta);

// Formulario público: candidato, solicitud, postulación y CV quedan vinculados
router.post('/postulaciones', procesarCV, crearPostulacion);

// Candidatos (protegido por JWT y rol)
router.get('/candidatos', autenticarJWT, requerirRol('Jefatura', 'Analista', 'Evaluador'), obtenerCandidatos);
router.post('/candidatos', autenticarJWT, requerirRol('Jefatura'), crearCandidato);
router.put('/candidatos/:id', autenticarJWT, requerirRol('Jefatura'), actualizarCandidato);

// Solicitudes y evaluaciones (GET /solicitudes admite ?estado=En proceso)
router.get('/solicitudes', autenticarJWT, requerirRol('Jefatura', 'Analista', 'Evaluador'), obtenerSolicitudes);
router.get('/solicitudes/:id/cv', autenticarJWT, requerirRol('Jefatura', 'Analista', 'Evaluador'), descargarCV);
router.post('/solicitudes', autenticarJWT, requerirRol('Jefatura'), crearSolicitud);
router.get('/solicitudes/:id', autenticarJWT, requerirRol('Jefatura', 'Analista', 'Evaluador'), obtenerSolicitud);
router.patch('/solicitudes/:id/iniciar', autenticarJWT, requerirRol('Evaluador'), iniciarEvaluacion);
router.patch('/solicitudes/:id/evaluar', autenticarJWT, requerirRol('Evaluador'), evaluarSolicitud);

// Entrevista en Google Calendar con enlace de Meet: Jefatura consulta; Analista y el Evaluador asignado agendan
router.get('/solicitudes/:id/reserva', autenticarJWT, requerirRol('Jefatura', 'Analista', 'Evaluador'), obtenerReserva);
router.post('/solicitudes/:id/reserva', autenticarJWT, requerirRol('Analista', 'Evaluador'), agendarEntrevista);
router.patch('/solicitudes/:id/reserva', autenticarJWT, requerirRol('Analista', 'Evaluador'), reprogramarEntrevista);

// Asistente de IA (Gemini): guía de entrevista orientativa, sin datos del postulante
router.post(
  '/solicitudes/:id/ia/entrevista',
  autenticarJWT,
  requerirRol('Jefatura', 'Analista', 'Evaluador'),
  sugerirGuiaEntrevista
);

// Dashboard y datos de prueba
router.get('/estadisticas', autenticarJWT, requerirRol('Jefatura', 'Analista', 'Evaluador'), obtenerEstadisticas);
router.post('/reset', autenticarJWT, requerirRol('Administrador'), resetearDatos);

export default router;
