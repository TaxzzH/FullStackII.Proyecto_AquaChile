# Guía de trabajo — EP3 AquaChile

Esta guía ordena el trabajo pendiente según el estado actual del repositorio y los criterios descritos en `Resumen_EP3_Rubrica.md`. El foco de desarrollo empieza en las funcionalidades nuevas de EP3; no rehacer la base ya implementada.

> **Ponderaciones:** revisar los porcentajes en la rúbrica oficial. `Resumen_EP3_Rubrica.md` describe los criterios, pero no incluye sus puntajes.

## Base existente — Prio 1: Mayormente implementada

**Ya está en el código:**

- Esquema MySQL para usuarios, ofertas, candidatos, solicitudes y postulaciones; hay datos iniciales para usuarios y ofertas.
- Login real con JWT, middleware de autenticación y restricciones por rol en rutas.
- El frontend consume el login del backend y guarda la sesión; las vistas internas requieren acceso.

**Antes de exponer funciones nuevas:** verificar los permisos de cada endpoint y la configuración de sesión. El backend todavía tiene un secreto JWT de respaldo en el código: en despliegues debe configurarse un `JWT_SECRET` fuerte y no depender del valor predeterminado. Mantener todos los datos de demostración ficticios.

## 2. Ofertas, portal público y flujo de postulación con CV

**Estado:** funcionalidad implementada y probada contra una base MySQL temporal aislada en Laragon; no se modificó la base de datos habitual. Falta la comprobación visual en el navegador usando el entorno local del proyecto.

La tabla `ofertas` ya existía y tiene datos de prueba; `postulaciones` ya contempla los metadatos del CV. Se completó la conexión de esas piezas:

- **API y administración:** CRUD de ofertas, publicar/despublicar y autorización por rol.
- **Portal público:** listado solo de ofertas publicadas, búsqueda, filtro por categoría, detalle y acceso al formulario de postulación.
- **Postulación:** el backend asocia oferta, candidato, solicitud y registro de postulación dentro de una transacción.
- **CV privado:** valida PDF/DOC/DOCX y tamaño máximo de 5 MB; guarda el archivo bajo `UPLOADS_DIR`, en una carpeta con nombre normalizado e identificador único; la descarga requiere autenticación y no hay una ruta estática pública para los archivos.
- **Frontend interno:** el detalle de la solicitud permite descargar el CV a Administrador/Analista y al Evaluador asignado. Jefatura no puede descargarlo.

**Comprobación manual pendiente:** levantar Laragon, backend y frontend; recorrer en navegador la creación/publicación de una oferta, la postulación con CV ficticio y la descarga autorizada. Para desplegar el backend, configurar almacenamiento persistente privado (el disco local no debe asumirse persistente en hosting efímero).

## 3. Swagger / OpenAPI

Documentar la API cuando las rutas y contratos principales estén definidos. Incluir autenticación Bearer JWT, endpoints de ofertas, postulaciones/CV y los flujos existentes de candidatos y evaluación; registrar parámetros, validaciones, ejemplos y respuestas de error. Mantener la documentación alineada con los cambios posteriores.

## 4. Integración de IA

Implementar un caso de uso acotado que apoye al equipo, por ejemplo un resumen del CV o sugerencias de entrevista vinculadas a la oferta. Mostrar los criterios utilizados y una advertencia clara: la salida es orientativa y requiere revisión humana; nunca debe decidir automáticamente contratar o descartar. Usar datos ficticios y no enviar CV ni datos sensibles a terceros.

## 5. Pruebas y calidad

Agregar pruebas mientras se desarrolla cada flujo y cerrar con el umbral de cobertura exigido: **al menos 85% en frontend y backend por separado**. Cubrir autenticación/permisos, ofertas y filtros, postulación/CV, validaciones y cambios de estado.

**Estado observado:** 56 pruebas frontend pasan al excluir `sumar.test.js`, que no puede cargar porque falta `src/functions/sumar.js` (el fallo no es de Resend). Las 11 pruebas de backend pasan; cubren validación de ofertas/CV, almacenamiento privado y restricciones JWT. Aún falta medir la cobertura de ambos proyectos y alcanzar el 85% exigido.

**Criterio de cierre:** suites reproducibles en ambos proyectos, cobertura independiente reportada y evidencia de los comandos/resultados para el informe.

## 6. Integración final, entregables y presentación

- Actualizar la documentación durante el desarrollo y completar el manual de usuario, documento técnico e informe de pruebas. Incluir capturas del login, administración de ofertas, postulación pública, CV, evaluación y dashboard.
- Mantener los README alineados con el código: explicar JWT, endpoints actuales, configuración de almacenamiento privado y pasos de ejecución.
- Preparar los enlaces y el historial de contribuciones en GitHub; entregar los proyectos sin dependencias instaladas ni secretos.
- Probar el recorrido completo en el entorno de demostración. El despliegue público es recomendado; si se presenta localmente, justificar la limitación y dejar claros los pasos para levantarlo.
- Ensayar la presentación de 30 minutos, repartir la participación y preparar demostraciones y respuestas técnicas.

**Orden sugerido:** empezar por el flujo de ofertas/postulación/CV, aplicando los permisos JWT existentes a las nuevas rutas desde el inicio → documentar la API cuando sus contratos estén definidos → integrar IA → completar pruebas y evidencias → cerrar documentación, despliegue o justificación local y ensayo.
