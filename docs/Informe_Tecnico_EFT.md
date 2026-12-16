# Informe técnico — EFT AquaChile

**Versión:** estado de `feature/cobertura-backend`, diciembre de 2026  
**Propósito:** actualización técnica para la Evaluación Final Transversal. Este documento complementa y actualiza el alcance técnico del documento de EA3 `Documento_Tecnico_Integracion_AquaChile.docx`.

## 1. Resumen

El sistema es un monorepositorio con frontend React/Vite/Bootstrap, API REST monolítica Express y MySQL. Un postulante puede consultar ofertas y postular públicamente con un CV; el backend persiste candidato, solicitud, postulación y metadatos de almacenamiento. Los usuarios internos acceden con JWT y permisos por rol. La aplicación también incluye administración de ofertas y usuarios, gestión de evaluaciones, descarga autorizada de CV y un asistente de entrevista con Gemini.

El código cubre el flujo principal de oferta → postulación → solicitud → evaluación. Resend envía un registro interno al correo del proyecto al confirmar una postulación; Calendar sigue siendo una acción de prueba independiente.

## 2. Arquitectura y componentes

| Componente | Tecnología | Ubicación |
|---|---|---|
| Interfaz web | React, Vite, Bootstrap 5, React Router | `proyectoAquaChile/src/` |
| API | Node.js, Express, JWT | `backendAquaChile/src/app.js`, `routes/api.js` |
| Persistencia | MySQL mediante `mysql2/promise` | `backendAquaChile/src/config/db.js` |
| Archivos CV | filesystem privado local o Google Drive configurado | `backendAquaChile/src/services/archivoCV.js`, `googleDrive.js` |
| IA | Google Gemini REST desde backend | `backendAquaChile/src/services/gemini.js` |
| Contrato API | Swagger/OpenAPI | `backendAquaChile/src/docs/openapi.js` |
| Pruebas | Vitest/RTL y `node:test` | `proyectoAquaChile/src/testing/`, `backendAquaChile/src/testing/` |

La interfaz consume la API por `proyectoAquaChile/src/services/api.js`. Las rutas protegidas verifican JWT y rol en el backend; no se confía únicamente en las guardas visuales.

## 3. Modelo de datos

- `usuarios`: correo único, hash de contraseña, rol, estado activo.
- `ofertas`: cargo, categoría, ubicación, modalidad, fechas, cupos, descripción, requisitos, beneficios, sueldo y estado de publicación.
- `candidatos`: nombre, correo único, teléfono y datos del cargo.
- `solicitudes`: candidato, cargo/familia, fecha, estado, evaluador, fecha de evaluación y observaciones.
- `postulaciones`: relación oferta/candidato/solicitud, identificador de carpeta, ruta/metadatos del CV y fecha.

Las relaciones y reglas de borrado se crean en `config/db.js`. El evaluador se guarda como nombre en `solicitudes`, no como clave foránea; esto depende de que el nombre usado para asignación coincida con el nombre de la cuenta.

## 4. Rutas y autorización

El catálogo de operaciones está disponible en Swagger UI (`/api-docs`) y OpenAPI (`/api/openapi.json`). Grupos principales:

| Grupo | Operaciones |
|---|---|
| Auth | Login, perfil protegido y listado público de cuentas demo |
| Usuarios | CRUD administrativo de cuentas; protegido por Administrador |
| Ofertas | Consulta pública de publicadas; CRUD interno según Jefatura/Analista |
| Postulaciones | Envío público multipart con CV y creación del flujo inicial |
| Candidatos | Consulta interna y alta/edición según rol |
| Solicitudes | Consulta, creación, inicio y registro de evaluación |
| CV | Descarga autenticada con comprobación del evaluador asignado |
| IA | Guía orientativa con autorización y transparencia de los datos enviados |
| Sistema | Estadísticas por estado y reset administrativo de la base de demo |

El middleware vuelve a cargar rol y estado desde MySQL en cada petición protegida. Los detalles de cada permiso están en `backendAquaChile/src/routes/api.js` y `proyectoAquaChile/src/utils/permisos.js`.

## 5. Archivos y privacidad

El middleware valida extensión, tipo y firma de PDF/DOC/DOCX, con límite de 5 MB. Se crea una carpeta identificada con nombre normalizado y UUID; la descarga no expone una ruta pública y exige JWT y autorización. Si Google Drive no está configurado, los CV se guardan bajo `UPLOADS_DIR` (por defecto `backendAquaChile/uploads/cvs`).

**Despliegue:** el almacenamiento local solo es persistente si el proveedor monta un volumen persistente privado. En alojamiento efímero se requiere configurar ese volumen o un almacenamiento de objetos antes de aceptar postulaciones. El repositorio no acredita un despliegue público verificado.

**Alcance actual:** solo se gestiona el CV. No hay endpoints/modelos para cargar, versionar o descargar el informe psicolaboral ni las notas/transcripción de entrevista.

El equipo reportó una prueba manual satisfactoria de una postulación que guardó el CV en Drive el 16-12-2026. La carpeta raíz se crea automáticamente si no se define `GOOGLE_DRIVE_CARPETA_ID`. La evidencia de esa prueba debe agregarse al paquete de entrega. En modo de prueba de OAuth, el refresh token puede caducar; se debe renovar siguiendo la guía del README si Google devuelve `invalid_grant`.

## 6. Integraciones externas

### Gemini

La clave se consume en backend. La guía usa información del cargo, filtra ciertos identificadores de notas opcionales y excluye nombre, contacto, CV y observaciones. El resultado es orientativo, con aviso de revisión humana; el modelo recibe instrucciones para no puntuar, rankear ni decidir contrataciones.

### Resend

Al confirmar la transacción de una postulación, el backend envía un resumen a `CORREO_PROYECTO` mediante la API de Resend. El mensaje registra la postulación y no incluye el CV adjunto. La clave `RESEND_API_KEY`, el destino y el remitente se configuran solo en `backendAquaChile/.env`; el resultado (ID de Resend o error) se escribe en el log del backend y el API informa si el aviso se envió. Un error de correo no revierte ni oculta una postulación confirmada.

El remitente predeterminado es `AquaChile <onboarding@resend.dev>`, válido para pruebas dirigidas al correo asociado a la cuenta Resend. Para este modo de demostración no hace falta verificar un dominio. La configuración ya no inserta la API key de Resend en el bundle de Vite.

El equipo reportó recepción real del aviso interno al enviar una postulación el 16-12-2026. Falta adjuntar una captura del correo y, si se conserva un log del backend, sanitizarlo antes de incluirlo. El flujo actual no envía confirmaciones al candidato ni avisos por asignación, avance o cierre.

### Google Calendar/Meet

Calendar continúa como acción de prueba aislada en el dashboard, con datos fijos; no persiste eventos ni los vincula a solicitudes. La implementación actual de Google sigue utilizando configuración frontend y no debe considerarse lista para publicar credenciales reales.

## 7. Seguridad y operación

- Usar únicamente cuentas y datos ficticios.
- Configurar un `JWT_SECRET` fuerte fuera de desarrollo; el secreto fallback del código es solo de desarrollo.
- Restringir `CORS_ORIGIN`, validar TLS de MySQL y no desplegar credenciales de demo.
- Mantener CV en almacenamiento privado persistente y limitar acceso a las cuentas autorizadas.
- No habilitar Calendar con credenciales reales en el bundle del cliente.
- El reset de demostración elimina los registros añadidos y repone usuarios/ofertas/candidatos base. Ejecutarlo solo contra una base aislada de prueba.
- El reset opera sobre MySQL: no puede retirar correos ya enviados y actualmente no elimina los archivos/carpetas creados en Google Drive. Antes de resetear, respaldar los registros necesarios; después, limpiar manualmente archivos de prueba que ya no se necesiten.
- Para acceso corporativo, documentar o implementar una simulación de Entra ID antes de afirmar compatibilidad; no hay integración real con AquaChile.

### Plan básico de mantenimiento

| Momento | Acción | Evidencia o control |
|---|---|---|
| Antes de cada demostración o entrega | Ejecutar pruebas frontend/backend, comprobar cobertura mínima, revisar el build y confirmar que `.env` y credenciales no estén en Git. | Informe de cobertura, resultado del build y revisión de `git status`. |
| Mensualmente y antes de un despliegue | Revisar dependencias y avisos de seguridad; aplicar actualizaciones compatibles y repetir las pruebas. | Registro breve de dependencias revisadas y cambios aplicados. |
| Antes de un reset o cambio de infraestructura | Respaldar MySQL y el almacenamiento de CV; comprobar que se pueda restaurar una copia. | Fecha, responsable y resultado de la comprobación de restauración. |
| Ante vencimiento, salida de un integrante o sospecha de exposición | Renovar o revocar claves/API tokens y actualizar el `.env` mediante un gestor seguro. En OAuth de prueba, renovar el refresh token cuando caduque. | Registro del cambio sin guardar ni publicar los valores secretos. |
| Durante pruebas de integraciones | Revisar los errores del backend y repetir pruebas ficticias de Resend y Drive tras cambios de configuración. | Capturas/logs sanitizados, sin datos personales ni tokens. |

El equipo debe designar a una persona responsable de cada revisión. Antes de un uso corporativo, la empresa debe definir responsables, retención de datos, frecuencia de respaldos y objetivos de recuperación; este prototipo no fija esas políticas.

## 8. Ejecución y pruebas

Los pasos locales, variables de entorno y requisitos de MySQL están en [README.md](../README.md). Para ejecutar ambas capas y generar evidencia:

```bash
node scripts/generar-evidencia-pruebas.js
```

El script ejecuta las suites de cobertura frontend y backend, registra rama/commit, conteos, porcentajes y logs completos en `docs/evidencias/cobertura/`. Se exige un mínimo de 85% de líneas por capa. Los tests simulan base de datos y servicios externos cuando corresponde; la evidencia automatizada no reemplaza la demostración real del despliegue o las integraciones.

## 9. Brechas para cerrar antes de la defensa

1. El equipo ya reportó la prueba real de Resend y Drive. Adjuntar capturas del correo recibido y de la carpeta/CV en Drive, más un log sanitizado; no incluir claves, tokens ni datos reales.
2. Implementar agenda configurable, invitados, enlace Meet, persistencia y reprogramación.
3. Completar archivos por postulante con informe y notas/transcripción; definir permisos, retención y consentimiento.
4. Añadir tablero Kanban/bitácora e indicadores de jefatura por carga, evaluador y retraso.
5. Configurar y verificar un despliegue con DB y almacenamiento persistente, o preparar instrucciones de ejecución reproducibles y evidencias del entorno académico.
6. Agregar capturas al manual y comprobar que correspondan a la versión entregada. El informe de cobertura ya está generado; volver a generarlo tras cambios de código.
7. Completar el registro de observaciones de EA2/EA3 con su responsable y evidencia, y confirmar que los autores de Git correspondan a cada integrante.
