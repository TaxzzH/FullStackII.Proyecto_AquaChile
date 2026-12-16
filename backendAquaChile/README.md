# Backend - Proyecto AquaChile (Node.js + Express + MySQL)

Servidor API REST desarrollado con **Express** y **MySQL 2 (Promise)** para administrar ofertas, postulaciones con CV y evaluaciones psicolaborales de AquaChile.

---

## 1. Instrucciones para Levantar la Base de Datos (Laragon)

La base de datos se ejecuta localmente mediante **Laragon**:

1. Abre el programa **Laragon**.
2. Haz clic en el botón **"Iniciar Todo"** (o *"Start All"*).
3. Verifica que el servicio **MySQL** figure activo en el puerto **`3306`**.
4. **¡Listo!** No necesitas crear manualmente la base de datos ni las tablas:
   * Al iniciar el backend, el código crea automáticamente la base de datos `aquachile_db`.
   * Crea las tablas `usuarios`, `ofertas`, `candidatos`, `solicitudes` y `postulaciones`.
   * Inserta usuarios, ofertas y datos iniciales de prueba cuando corresponde.

> **Credenciales por defecto en Laragon:**
> * **Host:** `localhost` (127.0.0.1)
> * **Puerto:** `3306`
> * **Usuario:** `root`
> * **Contraseña:** *(vacía)*
> * **Base de Datos:** `aquachile_db`

---

## 2. Instrucciones para Levantar el Servidor Backend

1. Abre una terminal y navega hasta la carpeta del backend:
   ```bash
   cd backendAquaChile
   ```
2. Instala las dependencias (solo la primera vez):
   ```bash
   npm install
   ```
3. Inicia el servidor en modo desarrollo (con reinicio automático al guardar cambios vía `nodemon`):
   ```bash
   npm run dev
   ```
   *(Para iniciar en modo estándar sin nodemon, puedes usar `npm start`).*

4. La consola confirmará que todo está listo con los siguientes mensajes:
   ```text
   Base de datos [aquachile_db] y tablas listas en MySQL (Laragon).
   Servidor Express AquaChile corriendo en: http://localhost:3000
   API disponible en: http://localhost:3000/api
   Documentación Swagger en: http://localhost:3000/api-docs
   ```

---

## Documentación de la API (Swagger / OpenAPI)

Con el backend levantado, abre **<http://localhost:3000/api-docs>**. Ahí está cada endpoint con sus parámetros, validaciones, ejemplos y códigos de error, y se puede probar desde el navegador:

1. Abre `POST /api/auth/login`, presiona **Try it out** y ejecuta el ejemplo (`paula@aquachile.cl` / `AquaChile2026!`).
2. Copia el `token` de la respuesta.
3. Presiona **Authorize**, pega el token y confirma. Desde ahí los endpoints protegidos (con candado) envían el JWT.

| Usuario de prueba | Rol |
| :--- | :--- |
| `paula@aquachile.cl` | Administrador |
| `sofia@aquachile.cl` | Analista |
| `juan@aquachile.cl`, `camila@aquachile.cl`, `rodrigo@aquachile.cl` | Evaluador |
| `marta@aquachile.cl` | Jefatura |

Todos usan la contraseña ficticia `AquaChile2026!`. La especificación en JSON está en <http://localhost:3000/api/openapi.json> (sirve para importarla en Postman).

* **`src/docs/openapi.js`**: especificación OpenAPI 3 escrita a mano.
* **`src/docs/swagger.js`**: publica Swagger UI y el JSON.
* **`src/testing/openapi.test.js`**: falla si una ruta de `src/routes/api.js` queda sin documentar, si una ruta protegida no declara el JWT o si un error no tiene ejemplo.

---

## Asistente de IA (Google Gemini)

En el detalle de una solicitud, Administrador, Analista y el Evaluador asignado pueden generar una **guía de entrevista orientativa**: criterios del cargo, preguntas sugeridas y qué observar en cada respuesta. Endpoint: `POST /api/solicitudes/:id/ia/entrevista`.

**Configuración:** crea una clave gratuita en <https://aistudio.google.com/apikey> y agrégala al `.env` del backend:

```env
GEMINI_API_KEY=tu_clave
GEMINI_MODEL=gemini-3.5-flash                # opcional
GEMINI_MODEL_RESPALDO=gemini-3.5-flash-lite  # opcional: responde si el principal está saturado
```

Sin clave, el resto del sistema funciona igual y el asistente responde `503` con un mensaje claro.

**Reglas de uso responsable (rúbrica EA3, punto 9a):**

| Regla | Cómo se cumple |
| :--- | :--- |
| No enviar CV ni datos sensibles a terceros | La consulta SQL del asistente solo trae datos del cargo y la oferta. Nunca se envían nombre, correo, teléfono, CV, observaciones ni el nombre del evaluador. Las notas opcionales del analista pasan por un filtro que elimina correos, teléfonos y RUT (`src/services/datosParaIA.js`). |
| La IA no decide | Las instrucciones del modelo prohíben puntajes, rankings y recomendaciones de contratar o descartar. El endpoint no modifica la solicitud. |
| Mostrar los criterios usados | La respuesta incluye `transparencia`: datos enviados, datos excluidos, datos eliminados de las notas, modelo e instrucciones. La pantalla los muestra. |
| Advertir limitaciones | Aviso de "Revisión humana obligatoria" y una lista de limitaciones detectadas por el modelo. |
| Revisión humana obligatoria | Las preguntas solo se pueden copiar después de marcar "Revisé estas sugerencias…", y el texto copiado indica quién las revisó. |

* **`src/services/gemini.js`**: llama a la API REST de Gemini con `fetch` y pide salida JSON con un esquema fijo.
* **`src/services/datosParaIA.js`**: arma los datos que se envían y elimina datos personales.
* **`src/controllers/iaController.js`**: valida permisos y devuelve la guía con la información de transparencia.
* **`src/testing/ia.test.js`**: prueba el filtro, el cliente de Gemini con la API simulada (sin gastar cuota) y los permisos de la ruta.

---

## Almacenamiento de CV en Google Drive

Cuando el `.env` tiene credenciales de Google Drive, cada postulación crea una carpeta `Nombre-Postulante-<uuid>` dentro de **"AquaChile - CVs de postulantes"** y sube ahí el CV. La carpeta raíz se crea sola la primera vez. Sin credenciales, los CV se guardan en disco (`UPLOADS_DIR`), como antes.

* El acceso a Drive ocurre solo en el backend. El formulario público nunca ve credenciales y los CV no quedan públicos: se descargan por `GET /api/solicitudes/:id/cv` con JWT y las mismas reglas de rol.
* Se usa el permiso `drive.file`: la app solo ve las carpetas y archivos que ella misma creó, no el resto del Drive.
* En la base de datos, `cvRuta = drive:<id del archivo>` y `carpetaUnica = drive:<id de la carpeta>`. Si la postulación falla después de subir el CV, la carpeta se borra de Drive.

**Cómo obtener las credenciales (una vez):**

1. Google Cloud Console → *APIs y servicios* → habilita **Google Drive API**.
2. *Pantalla de consentimiento de OAuth* → tipo Externo → agrega tu correo en **Usuarios de prueba**.
3. *Credenciales* → *Crear credenciales* → **ID de cliente de OAuth** → tipo *Aplicación web* → URI de redireccionamiento autorizado: `https://developers.google.com/oauthplayground`. Copia el ID y el secreto de cliente.
4. En <https://developers.google.com/oauthplayground>, engranaje ⚙ → marca *Use your own OAuth credentials* y pega el ID y el secreto.
5. En el paso 1 escribe el permiso `https://www.googleapis.com/auth/drive.file` → *Authorize APIs* → inicia sesión → en el paso 2 pulsa *Exchange authorization code for tokens* y copia el **Refresh token**.
6. Pega los tres valores en el `.env` del backend (`GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`) y reinicia el servidor.

> Mientras la app de OAuth esté en estado "Prueba", Google invalida el refresh token a los 7 días. Si la subida falla con `invalid_grant`, repite el paso 5.

Las pruebas (`src/testing/googleDrive.test.js`) simulan las respuestas de Google y nunca suben archivos reales.

---

## Entrevistas en Google Calendar con enlace de Meet

Desde el detalle de una solicitud, el Analista o el Evaluador asignado eligen fecha, hora, duración y participantes. El backend crea el evento en Google Calendar con un enlace de **Google Meet**, Google envía las invitaciones y la reserva queda guardada en la tabla `reservas` (identificador del evento, fecha, hora, estado, participantes y enlaces). Jefatura solo consulta.

* **Reprogramar** mueve el mismo evento (el enlace de Meet se mantiene), Google avisa del cambio a los participantes y la reserva pasa a estado *Reprogramada*.
* **Consistencia:** si MySQL falla después de crear el evento, el evento se elimina de Calendar; si falla después de reprogramar, el evento vuelve a su horario anterior.
* **Destinatarios de prueba:** las cuentas ficticias (`@aquachile.cl`, `@ejemplo.cl`) no son buzones nuestros. Su invitación llega a un alias de `CORREO_PROYECTO`: `juan@aquachile.cl` → `correo.proyecto+juan@gmail.com`. Un correo real de prueba (por ejemplo, el que usa un candidato de prueba al postular) se invita tal cual. La pantalla muestra a qué correo llegó cada invitación.
* **Reglas:** fecha y hora futuras, entre 08:00 y 20:00 (hora de Chile), duración de 30, 45, 60 o 90 minutos, una reserva por solicitud y no se agenda en solicitudes Finalizadas o Rechazadas.
* Las credenciales viven solo en el `.env` del backend; el navegador nunca habla con Google.

**Cómo obtener las credenciales:** sigue los pasos de Drive con estos cambios:

1. En Google Cloud Console habilita también **Google Calendar API**.
2. En OAuth Playground escribe en el paso 1 el permiso `https://www.googleapis.com/auth/calendar.events` (puedes escribir este y el de Drive separados por un espacio para obtener un solo refresh token que sirva para ambos).
3. Pega el refresh token en `GOOGLE_CALENDAR_REFRESH_TOKEN`. Si usas el mismo cliente OAuth que Drive, deja vacíos `GOOGLE_CALENDAR_CLIENT_ID` y `GOOGLE_CALENDAR_CLIENT_SECRET`.
4. Completa `CORREO_PROYECTO` y reinicia el servidor.

Las pruebas (`src/testing/googleCalendar.test.js` y `src/testing/reservas.test.js`) simulan a Google y nunca crean eventos reales. El reset de datos de prueba borra las reservas de MySQL, pero no los eventos ya creados en Calendar.

---

## 3. Resumen de Archivos Clave del Backend

A continuación se explican los componentes fundamentales de la arquitectura:

### 1. Servidor y Configuración
* **`src/app.js`**: Punto de entrada del servidor Express. Configura los middlewares globales:
  * **CORS:** Permite peticiones cruzadas desde el frontend de React (`http://localhost:5173`).
  * **express.json:** Procesa peticiones con cuerpo en formato JSON (`req.body`); la carga CV usa `multipart/form-data`.
  * **Rutas:** Monta los endpoints bajo el prefijo `/api`.
  * **Arranque:** Conecta a MySQL e inicia el listener en el puerto 3000.
* **`.env`** (opcional, se crea copiando `.env.example` y no se sube al repositorio): Archivo de variables de entorno con las credenciales de conexión (`PORT`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT`). Permite cambiar credenciales sin tocar el código fuente.
* **`package.json`**: Define los scripts (`dev`, `start`, `test`), el tipo de módulo ES (`"type": "module"`) y las dependencias del backend.

### 2. Base de Datos y Persistencia
* **`src/config/db.js`**: Gestiona la conexión con MySQL mediante un Pool (`mysql2/promise`) y variables de entorno. Incluye:
  * Creación automática de la base de datos local; para una BD administrada se puede configurar `DB_SKIP_CREATE=true` y `DB_SSL=true` cuando corresponda.
  * Tablas relacionales de usuarios, ofertas, candidatos, solicitudes, postulaciones y reservas. Las postulaciones vinculan oferta, candidato, solicitud y metadatos del CV; las reservas guardan el evento de Google Calendar y el enlace de Meet de cada entrevista.
  * Función `sembrarDatosIniciales()` para poblar la base de datos al arrancar por primera vez o al usar el botón de reinicio.
* **`src/services/archivoCV.js`** y **`src/middlewares/subidaCV.js`**: Guardan CV en Google Drive (`src/services/googleDrive.js`) o, sin credenciales, en el directorio privado `UPLOADS_DIR`; validan formato/tamaño y resuelven rutas relativas para facilitar cambiar el backend de almacenamiento sin modificar la BD.

### 3. Rutas y Controladores
* **`src/routes/api.js`**: Mapea las rutas públicas y protegidas; las operaciones internas usan JWT y permisos por rol.
* **`src/controllers/postulacionController.js`**: Contiene la lógica del negocio y las consultas SQL:
  * `crearPostulacion`: Valida campos, registra al candidato e inserta su solicitud en estado *"Pendiente"*.
  * `obtenerCandidatos`: Retorna la lista de postulantes y el estado de su solicitud.
  * `obtenerSolicitudes`: Retorna las solicitudes de evaluación con soporte de filtrado (`?estado=...`).
  * `iniciarEvaluacion`: Cambia el estado de una solicitud de *"Pendiente"* a *"En proceso"*.
  * `evaluarSolicitud`: Actualiza la fecha, observaciones y resolución final (*"Finalizada"* o *"Rechazada"*).
  * `obtenerEstadisticas`: Calcula los totales para las tarjetas del Dashboard.
  * `resetearDatos`: Restablece la base de datos a los datos de prueba iniciales.

---

## 4. Resumen de Endpoints de la API

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| **GET** | `/api/ofertas/publicadas` | Lista ofertas publicadas; acepta búsqueda `?q=` y filtro `?categoria=`. |
| **GET** | `/api/ofertas/publicadas/:id` | Devuelve el detalle público de una oferta publicada. |
| **GET** | `/api/ofertas` | Lista ofertas para usuarios internos autenticados. |
| **GET** | `/api/ofertas/:id` | Consulta una oferta desde el panel interno. |
| **POST** | `/api/ofertas` | Crea una oferta (Administrador o Analista). |
| **PUT** | `/api/ofertas/:id` | Edita o publica/despublica una oferta (Administrador o Analista). |
| **DELETE** | `/api/ofertas/:id` | Elimina una oferta sin postulaciones asociadas; de lo contrario debe despublicarse para conservar el historial. |
| **POST** | `/api/postulaciones` | Recibe `multipart/form-data` (`nombre`, `correo`, `telefono`, `ofertaId`, `cv`) y guarda candidato, solicitud y postulación vinculados. CV PDF/DOC/DOCX, máximo 5 MB. |
| **GET** | `/api/candidatos` | Lista los candidatos registrados. |
| **POST** | `/api/candidatos` | Registra un candidato desde el sistema interno. |
| **PUT** | `/api/candidatos/:id` | Actualiza los datos de un candidato. |
| **GET** | `/api/solicitudes` | Lista las solicitudes de evaluación (acepta parámetro opcional `?estado=En proceso`, etc.). |
| **POST** | `/api/solicitudes` | Crea una solicitud para un candidato existente. |
| **GET** | `/api/solicitudes/:id` | Devuelve el detalle de una solicitud. |
| **GET** | `/api/solicitudes/:id/cv` | Descarga el CV con autenticación; Admin/Analista pueden acceder y Evaluador solo a solicitudes asignadas. |
| **PATCH** | `/api/solicitudes/:id/iniciar` | Cambia una solicitud *"Pendiente"* a *"En proceso"*. |
| **PATCH** | `/api/solicitudes/:id/evaluar` | Guarda la evaluación como *"En proceso"*, *"Finalizada"* o *"Rechazada"*. |
| **GET** | `/api/solicitudes/:id/reserva` | Consulta la entrevista agendada (Jefatura, Analista y Evaluador asignado). |
| **POST** | `/api/solicitudes/:id/reserva` | Agenda la entrevista en Google Calendar con enlace de Meet e invitaciones (Analista y Evaluador asignado). |
| **PATCH** | `/api/solicitudes/:id/reserva` | Reprograma la entrevista y avisa a los participantes. |
| **GET** | `/api/estadisticas` | Devuelve los contadores en tiempo real para el panel principal. |
| **POST** | `/api/reset` | Restaura los datos iniciales de prueba en MySQL. |
| **GET** | `/api/health` | Comprobación de estado del servidor. |

Los archivos no se sirven como contenido estático. Con Google Drive configurado los CV quedan en Drive, lo que sirve también en plataformas con disco efímero. Sin Drive, configura `UPLOADS_DIR` como un directorio privado persistente y excluido de Git.

## Pruebas y cobertura

```bash
npm test          # ejecuta las pruebas (node --test)
npm run coverage  # pruebas + reporte de cobertura; falla si líneas, ramas o funciones bajan de 85 %
```

Las pruebas no necesitan Laragon, Google ni Gemini. `src/testing/apoyo/entorno.js` reemplaza MySQL por una base de datos falsa en memoria y vacía las credenciales del `.env`, así ninguna prueba sube archivos a Drive ni gasta cuota de Gemini. Los controladores se prueban llamándolos directamente con peticiones simuladas: validaciones, permisos por rol, transacciones (commit y rollback), errores de MySQL y limpieza del CV si una postulación falla.

| Archivo de prueba | Qué cubre |
| :--- | :--- |
| `db.test.js` | Creación de tablas, siembra de datos y contraseñas cifradas con bcrypt |
| `controladores.test.js` | Login JWT, middlewares de token y rol, descarga de CV y asistente de IA |
| `ofertas.test.js` | Portal público y administración de ofertas |
| `postulaciones.test.js` | Postulación con CV, candidatos, solicitudes, evaluación, estadísticas y reset |
| `app.test.js` | Health check, 404, CORS y arranque del servidor |
| `archivoCV.test.js`, `googleDrive.test.js` | Almacenamiento de CV en disco y en Google Drive |
| `googleCalendar.test.js`, `reservas.test.js` | Evento con Meet, invitaciones, reprogramación, permisos y consistencia con MySQL |
| `ia.test.js`, `openapi.test.js`, `rutasOfertas.test.js` | Gemini, documentación Swagger y rutas protegidas |
