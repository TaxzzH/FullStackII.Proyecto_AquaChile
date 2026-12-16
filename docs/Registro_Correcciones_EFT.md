# Registro de correcciones — EFT AquaChile

Completar con las observaciones literales recibidas en EA2, EA3 y retroalimentación del cliente. No atribuir una corrección a una observación ni a una persona hasta confirmarlo con el equipo. Adjuntar enlaces a commits, pruebas o capturas. Las filas de abajo siguen pendientes porque no se dispone aquí del texto original de las observaciones ni de la confirmación de responsables.

| ID | Evaluación/origen | Observación recibida | Cambio aplicado | Responsable | Evidencia (commit/prueba/captura) | Estado |
|---|---|---|---|---|---|---|
| EFT-01 |  |  |  |  |  | Pendiente |
| EFT-02 |  |  |  |  |  | Pendiente |
| EFT-03 |  |  |  |  |  | Pendiente |

## Cambios actualmente verificables en el repositorio

Estos puntos describen capacidades observables en el código y sirven como base para completar el registro. No se declaran como respuesta a una observación específica hasta que el equipo confirme el origen y responsable:

- Roles/permisos, estado activo y administración de usuarios: `backendAquaChile/src/middlewares/authMiddleware.js`, `backendAquaChile/src/controllers/usuariosController.js`, pruebas en `backendAquaChile/src/testing/`.
- Asignación de postulaciones a evaluadores activos según carga: `backendAquaChile/src/services/asignacionEvaluador.js`, `backendAquaChile/src/controllers/postulacionController.js`.
- Almacenamiento privado del CV y descarga autorizada, local o Drive configurado: `backendAquaChile/src/services/archivoCV.js`, `backendAquaChile/src/services/googleDrive.js`, `backendAquaChile/src/controllers/archivoController.js`.
- Registro interno de una postulación exitosa mediante Resend, con manejo de fallo sin revertir la postulación: `backendAquaChile/src/services/notificacionPostulacion.js`, `backendAquaChile/src/controllers/postulacionController.js`.
- Asistente de entrevista con minimización de datos y revisión humana: `backendAquaChile/src/services/datosParaIA.js`, `backendAquaChile/src/services/gemini.js`, `proyectoAquaChile/src/pages/AsistenteIA.jsx`.
- Documentación OpenAPI y suites automatizadas en frontend/backend: `backendAquaChile/src/docs/openapi.js`, `proyectoAquaChile/src/testing/`, `backendAquaChile/src/testing/`.
- Evidencia reproducible de cobertura: `scripts/generar-evidencia-pruebas.js` y `docs/evidencias/cobertura/Informe_Cobertura.md`.

El equipo reportó pruebas manuales satisfactorias de correo Resend y almacenamiento en Google Drive el 16-12-2026. Falta adjuntar capturas/logs sanitizados y asociarlos a las observaciones originales si fueron parte de una corrección.

## Acciones manuales pendientes

- Completar la columna de origen/observación con retroalimentación real.
- Identificar responsables y enlazar commits.
- Adjuntar capturas y resultados de pruebas de aceptación con MySQL y servicios de demostración; no incluir `.env`, claves, tokens, CV reales ni datos personales.
- Registrar la URL de despliegue o dejar constancia de que la demostración será local.
- Revisar `git log` en equipo para asegurar que los autores de los commits representan correctamente las contribuciones individuales.
