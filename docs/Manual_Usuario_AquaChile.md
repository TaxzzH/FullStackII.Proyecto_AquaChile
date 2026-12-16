# Manual de usuario — MVP AquaChile

**Versión:** EFT 2026  
**Audiencia:** postulantes y usuarios internos de demostración  
**Datos:** utilizar exclusivamente cuentas, CV y antecedentes ficticios.

## 1. Antes de empezar

El portal público está disponible en `/ofertas`. Para las funciones internas, el equipo debe iniciar MySQL, levantar el backend y después el frontend siguiendo [README.md](../README.md). El sistema es un prototipo académico: no usar datos personales ni credenciales corporativas.

Las cuentas de demostración iniciales son:

| Perfil | Correo |
|---|---|
| Administrador | paula@aquachile.cl |
| Analista | sofia@aquachile.cl |
| Evaluador | juan@aquachile.cl |
| Evaluador | camila@aquachile.cl |
| Evaluador | rodrigo@aquachile.cl |
| Jefatura | marta@aquachile.cl |

Las cuentas base se crean con una contraseña común de demostración definida en `backendAquaChile/src/config/db.js`. Cambiarla antes de cualquier demostración fuera del entorno local y no reutilizarla en producción. La lista rápida del login enseña las cuentas demo activas y sus roles vigentes.

## 2. Portal público y postulación

1. Abrir **Oportunidades laborales** en `/ofertas`.
2. Buscar por cargo, ubicación o descripción, o filtrar por categoría.
3. Abrir una oferta para revisar sus requisitos y detalles.
4. Seleccionar postular y completar nombre, correo, teléfono y CV ficticio.
5. Adjuntar un archivo PDF, DOC o DOCX de hasta 5 MB y enviar.

La API valida nuevamente los datos y el contenido del archivo. Al recibir una postulación válida, registra o actualiza el candidato, crea una solicitud pendiente, asigna un evaluador activo con menor carga y almacena el CV en una carpeta única. Si Drive está configurado, la carpeta se crea en Google Drive; si no, se usa el almacenamiento local privado del backend. Si la persona ya se postuló a la misma oferta, la API rechaza el duplicado.

## 3. Acceso y funciones por perfil

En `/login`, elegir una tarjeta demo o ingresar las credenciales de una cuenta interna. Las rutas y acciones disponibles dependen del rol:

| Perfil | Uso previsto |
|---|---|
| Administrador | Crear, cambiar y eliminar cuentas; activar/desactivar usuarios; resetear datos de demostración. |
| Jefatura | Gestionar ofertas, candidatos y solicitudes; consultar evaluaciones, CV y asistente de entrevista. |
| Analista | Consultar ofertas, candidatos y solicitudes; exportar solicitudes; consultar CV y asistente de entrevista. |
| Evaluador | Consultar solicitudes asignadas, iniciar y registrar evaluaciones; acceder al CV y asistente solo en sus solicitudes. |

La API comprueba JWT y permisos además de las restricciones de la interfaz. Un cambio de rol o desactivación se verifica desde la base de datos en cada solicitud protegida.

## 4. Gestión del proceso interno

### Jefatura

- En **Ofertas**, crear o editar cargos, requisitos, ubicación, cupos y remuneración. Una oferta puede guardarse como borrador o publicarse/despublicarse.
- En **Candidatos**, consultar, crear o editar registros.
- En **Solicitudes**, registrar una nueva solicitud y asignar un evaluador.
- Consultar los estados y resultados desde las vistas de solicitudes y resumen.

La eliminación de una oferta con postulaciones asociadas se bloquea para proteger el historial. En ese caso, despublicarla conserva la información.

### Analista

- Consultar las ofertas internas, candidatos y solicitudes.
- Filtrar solicitudes y exportar el resultado a CSV.
- Abrir el detalle para revisar información autorizada, descargar el CV y generar una guía de entrevista.

### Evaluador

- Consultar únicamente solicitudes asignadas a su cuenta.
- Desde el detalle, iniciar una solicitud pendiente para pasarla a **En proceso**.
- Registrar fecha, estado y observaciones de la evaluación. La API valida los estados y las reglas de fecha y observaciones.

### Agendar la entrevista (Google Calendar y Meet)

En el detalle de una solicitud, la tarjeta **Entrevista psicolaboral (Google Calendar y Meet)** muestra la entrevista agendada o permite crearla.

1. Como Analista o como el Evaluador asignado, pulsar **Agendar entrevista**.
2. Elegir fecha, hora de inicio (entre 08:00 y 20:00, hora de Chile) y duración (30, 45, 60 o 90 minutos).
3. Marcar a quién invitar: el candidato, el evaluador asignado y, si corresponde, otros correos de prueba separados por coma (máximo cinco).
4. Pulsar **Agendar entrevista**. El sistema crea el evento en Google Calendar con enlace de Google Meet y Google envía las invitaciones.

La tarjeta muestra la fecha, el estado de la reserva, cada participante con el correo al que llegó su invitación y los botones **Unirse a Google Meet** y **Ver en Google Calendar**. Para cambiar el horario, pulsar **Reprogramar**: se mantiene el mismo evento y enlace de Meet, Google avisa del cambio a los participantes y la reserva queda como *Reprogramada*.

- Jefatura consulta la entrevista, pero no puede agendarla ni reprogramarla.
- No se puede agendar en solicitudes Finalizadas o Rechazadas.
- Las cuentas ficticias (`@aquachile.cl`, `@ejemplo.cl`) reciben la invitación en un alias del correo de prueba del proyecto, por ejemplo `correo.proyecto+juan@gmail.com`.
- Si Google Calendar no está configurado o rechaza la operación, la pantalla muestra el error y no se guarda ninguna reserva.

### Asistente de entrevista

En una solicitud autorizada, generar preguntas y criterios orientativos a partir de la información del cargo. Revisar y adaptar las sugerencias antes de utilizarlas. La IA no evalúa ni recomienda contratar o descartar personas.

## 5. Administración y reset

En **Administrar usuarios**, el Administrador puede crear cuentas, editar rol, activar/desactivar o eliminar otras cuentas. La interfaz y la API bloquean la eliminación de la cuenta propia y protegen la existencia de un Administrador activo.

El botón **Resetear datos de prueba** es destructivo: repone cuentas, ofertas y candidatos base, y elimina los registros agregados para la demo. Usarlo solo en una base aislada con datos ficticios. Vuelve a iniciar sesión con una cuenta base después del reset. El reset afecta a MySQL, no puede borrar correos ya enviados y no elimina las carpetas/CV que ya se guardaron en Google Drive; el equipo debe limpiar esos archivos de prueba manualmente si corresponde.

## 6. Registro de postulaciones por correo

Después de registrar una postulación, el sistema envía un resumen al correo del proyecto configurado en `CORREO_PROYECTO` en el `.env` del backend. El mensaje incluye postulante, contacto, oferta, evaluador e identificadores del registro; no adjunta el CV. El equipo reportó haber recibido correctamente una notificación en una prueba manual el 16-12-2026; la captura del correo debe agregarse a la evidencia de entrega. Si el envío falla, la postulación se conserva y la pantalla informa que el equipo debe revisar los logs del backend.

Para la demostración con el remitente de prueba `onboarding@resend.dev`, `CORREO_PROYECTO` debe ser el correo asociado a la cuenta de Resend. Si Resend rechaza el destinatario, la postulación igual queda registrada; revisar la respuesta de error en el backend. No se requiere verificar dominio para enviar al correo dueño de la cuenta en el modo de prueba.


## 7. Evidencias visuales que debe agregar el equipo

Tomar capturas en una ejecución local con datos ficticios, sin mostrar `.env`, claves, tokens ni archivos personales:

- Portal público con búsqueda/filtro y detalle de una oferta.
- Formulario de postulación y confirmación de envío.
- Correo interno recibido por Resend y carpeta/CV creado en Drive para una postulación ficticia.
- Vista de candidatos y tabla de solicitudes en más de un estado.
- Detalle de solicitud, descarga autorizada de CV y guía de IA con revisión humana.
- Entrevista agendada en la tarjeta de la solicitud, el evento en Google Calendar con enlace de Meet, la invitación recibida y la misma entrevista después de reprogramarla.
- Vistas por perfil y acciones restringidas.
- Panel de Administración de usuarios y diálogo previo al reset.
- Swagger UI y resultado del informe de cobertura.

Las capturas deben corresponder a una ejecución real con datos ficticios. Ocultar correos personales, claves, tokens, direcciones privadas, `.env` y archivos de candidatos. La captura de Drive debe mostrar únicamente la carpeta/archivo de prueba autorizado.
## 8. Límites conocidos

- El almacenamiento local requiere un directorio persistente; Google Drive depende de configuración OAuth en el backend. El equipo reportó una prueba real exitosa de guardado, pero falta adjuntar su evidencia a la entrega.
- Actualmente la carpeta del postulante almacena el CV. El informe psicolaboral y las anotaciones/transcripción no tienen un flujo de carga/consulta de archivos implementado.
- La agenda de entrevistas depende de credenciales OAuth de Google en el backend; en modo de prueba el refresh token caduca a los 7 días. Reprogramar no cancela la entrevista: no hay opción para cancelarla desde la aplicación.
- La interfaz presenta solicitudes en tablas y filtros; no incluye tablero Kanban ni métricas de carga/plazos por evaluador.
- La aplicación debe ejecutarse con servicios de demostración y datos ficticios. Consultar el [informe técnico EFT](Informe_Tecnico_EFT.md) para seguridad, despliegue y brechas.
