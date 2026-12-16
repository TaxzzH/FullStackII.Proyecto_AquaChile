# Especificación de requisitos — MVP AquaChile

**Versión:** EFT 2026  
**Fuente principal:** rúbrica EFT DSY1104 incluida en `docs/ET/`.  
**Estado:** requisitos trazados al código actual; lo marcado parcial o pendiente requiere implementación o validación adicional.

## 1. Propósito y alcance

El MVP centraliza la recepción de postulaciones y el seguimiento de evaluaciones psicolaborales para datos ficticios. Incluye portal React, API monolítica Express, persistencia MySQL, autenticación JWT y documentación OpenAPI. No es un sistema productivo ni reemplaza las plataformas corporativas de AquaChile.

## 2. Actores

- **Postulante:** consulta ofertas y envía una postulación pública con CV ficticio.
- **Administrador:** gestiona cuentas y restablece los datos de demostración.
- **Jefatura:** administra ofertas, candidatos y solicitudes; consulta el proceso.
- **Analista:** consulta información, exporta solicitudes y prepara entrevistas.
- **Evaluador:** atiende las solicitudes asignadas y registra resultados.

## 3. Requisitos funcionales y trazabilidad

| ID | Requisito | Estado | Evidencia/código |
|---|---|---|---|
| RF-01 | El portal permite consultar ofertas publicadas con búsqueda, filtros y detalle sin sesión. | Implementado | `proyectoAquaChile/src/pages/OfertasPublicas.jsx`; `backendAquaChile/src/controllers/ofertaController.js` |
| RF-02 | Usuarios autorizados pueden crear, editar, publicar y despublicar ofertas. | Implementado | `OfertasAdmin.jsx`, `OfertaForm.jsx`, `ofertaController.js` |
| RF-03 | El postulante envía sus datos y CV con validación en cliente y servidor. | Implementado | `FormularioPostulacion.jsx`, `subidaCV.js`, `postulacionController.js` |
| RF-04 | Cada postulación se vincula a candidato, oferta, solicitud y archivo privado con identificador de carpeta único. | Implementado para CV | `postulacionController.js`, `archivoCV.js`, `googleDrive.js`; faltan adjuntos de informe y transcripción. El equipo reportó una prueba manual exitosa de guardado en Drive el 16-12-2026; queda adjuntar evidencia verificable. |
| RF-05 | La aplicación asigna evaluadores activos disponibles a postulaciones y permite asignación manual para solicitudes internas. | Implementado | `asignacionEvaluador.js`, `postulacionController.js`, `NuevaSolicitud.jsx` |
| RF-06 | Los usuarios pueden consultar solicitudes y actualizar el ciclo de evaluación con controles de permisos. | Parcial | Estados persistidos y validaciones implementados; no hay Kanban ni bitácora inmutable de cambios. |
| RF-07 | Los permisos por rol se validan en UI y API, y el CV solo se entrega a perfiles autorizados. | Implementado | `authMiddleware.js`, `routes/api.js`, `archivoController.js`, `utils/permisos.js` |
| RF-08 | La API ofrece persistencia y operaciones de negocio documentadas en Swagger/OpenAPI. | Implementado | `config/db.js`, `controllers/`, `docs/openapi.js` |
| RF-09 | Al registrar exitosamente una postulación, enviar un registro al correo del proyecto mediante Resend. | Implementado y configurado; evidencia manual pendiente | Backend envía los datos de la postulación después del commit; informa y registra en logs si Resend falla. No adjunta CV. El equipo reportó recepción real del aviso el 16-12-2026; falta incorporar captura/log sanitizado a la entrega. |
| RF-10 | La aplicación permite crear/reprogramar una entrevista Calendar/Meet y persistir sus participantes y enlace. | Implementado; prueba real pendiente | `reservaController.js`, `googleCalendar.js`, tabla `reservas`, `AgendaEntrevista.jsx`. Analista y Evaluador asignado agendan desde el detalle de la solicitud; el backend crea el evento con Meet e invitaciones, guarda identificador, fecha, estado y enlaces, y permite reprogramar. Jefatura solo consulta. Falta la prueba con la cuenta Google del proyecto y su captura. |
| RF-11 | Una función IA de apoyo ofrece sugerencias sujetas a revisión humana y transparenta los datos usados. | Implementado como asistente | `iaController.js`, `datosParaIA.js`, `gemini.js`, `AsistenteIA.jsx`; no toma decisiones de selección. |
| RF-12 | Las pruebas de ambas capas se ejecutan y reportan cobertura de líneas de al menos 85% por capa. | Implementado y medido | `scripts/generar-evidencia-pruebas.js`; informe en `docs/evidencias/cobertura/`. Último reporte: 88,99% frontend y 94,35% backend. |
| RF-13 | El equipo entrega documentación de uso, técnica, requisitos, pruebas, despliegue y correcciones. | Parcial | Se incluyen guías y reportes base; capturas, registro de observaciones y despliegue deben completarse. |

## 4. Requisitos no funcionales

- **RNF-01 Seguridad:** contraseñas con hash; JWT para acceso interno; verificación de rol y estado activo en el backend.
- **RNF-02 Privacidad:** datos y adjuntos solo ficticios; el CV no se publica como recurso estático y la descarga se autoriza en backend.
- **RNF-03 Validación:** validar datos tanto en interfaz como en servidor; los errores de API se devuelven en JSON.
- **RNF-04 Persistencia:** MySQL contiene usuarios, ofertas, candidatos, solicitudes, postulaciones y reservas de entrevista; archivos necesitan almacenamiento persistente en despliegue.
- **RNF-05 Mantenibilidad:** mantener separadas las carpetas frontend/backend, documentar variables y ejecutar las suites mediante los comandos versionados.
- **RNF-06 Acceso corporativo:** la solución debe contemplar evolución a Microsoft Entra ID o una simulación funcional; la integración corporativa real no se exige para la EFT.

## 5. Fuera de alcance o no acreditado

No se declara como terminado el envío de confirmaciones al candidato ni de avisos por asignación, avance o cierre; actualmente se envía un registro interno al correo del proyecto al crear una postulación. La agenda con Calendar/Meet está implementada, pero aún no se acredita con una prueba real y su captura. También siguen pendientes la carga de informes/transcripciones, el Kanban, la migración real a Entra ID y el despliegue persistente. Tampoco se afirma que las pruebas automatizadas sustituyan pruebas de aceptación con servicios reales.
