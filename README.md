# Proyecto AquaChile

Aplicación web para administrar ofertas y postulaciones, almacenar CV de forma privada y gestionar evaluaciones psicolaborales (DSY1104 Full Stack II). Usa datos ficticios.

- `proyectoAquaChile/`: frontend con React, Vite y Bootstrap 5.
- `backendAquaChile/`: API REST con Express.
- MySQL: guarda ofertas, candidatos, postulaciones y solicitudes.

## Cómo levantar el proyecto

Necesitas Node.js 18 o superior y Laragon. Usa tres pasos, cada uno en su propia terminal cuando corresponda:

1. **Base de datos:** abre Laragon y aprieta "Iniciar Todo". MySQL debe quedar activo en el puerto 3306.
2. **Backend:** crea la base de datos y los datos de prueba al iniciar.
   ```bash
   cd backendAquaChile
   npm install
   npm start
   ```
3. **Frontend:**
   ```bash
   cd proyectoAquaChile
   npm install
   npm run dev
   ```

Luego abre la dirección que indica la terminal, normalmente <http://localhost:5173>.

Si tu MySQL usa otra contraseña o puerto, copia `backendAquaChile/.env.example` como `.env` y ajusta los valores.

## Flujos del sistema

- El portal público de ofertas está en `/ofertas`; permite buscar, filtrar y consultar ofertas publicadas.
- Desde el detalle de una oferta se puede postular y adjuntar un CV PDF, DOC o DOCX (máximo 5 MB).
- El sistema interno requiere iniciar sesión; los permisos se verifican en el frontend y en la API mediante JWT.
- Los CV se guardan bajo el directorio privado configurado en `UPLOADS_DIR` (por defecto `backendAquaChile/uploads/cvs`) y se descargan desde el detalle de la solicitud solo con autorización.
- Desde el detalle de la solicitud, el Analista o el Evaluador asignado agendan y reprograman la entrevista en Google Calendar con enlace de Meet; la reserva queda guardada en MySQL. Configuración en [backendAquaChile/README.md](backendAquaChile/README.md#entrevistas-en-google-calendar-con-enlace-de-meet).

Al desplegar el backend, configura `UPLOADS_DIR` en un disco persistente y privado. En entornos de nube con sistema de archivos efímero se debe conectar almacenamiento de objetos persistente antes de recibir postulaciones reales. La conexión MySQL se configura mediante variables `DB_*`; para una base de datos en la nube usa `DB_SSL=true` y `DB_SKIP_CREATE=true` cuando corresponda.

## Pruebas

Para ejecutar ambas suites, comprobar el mínimo de cobertura por capa y generar un informe reproducible con resumen y logs:

```bash
node scripts/generar-evidencia-pruebas.js
```

El informe más reciente y las salidas completas se guardan en `docs/evidencias/cobertura/`. El frontend falla si la cobertura de líneas baja del 85%; el comando de cobertura del backend comprueba líneas, ramas y funciones.

También se pueden ejecutar las pruebas por separado:

- Desde `proyectoAquaChile`:

  - `npm test`: ejecuta las pruebas unitarias con Vitest.
  - `npm run coverage`: genera los reportes HTML, JSON y de consola.

- Desde `backendAquaChile`:
  - `npm test`: ejecuta las pruebas con el ejecutor nativo de Node.js.
  - `npm run coverage`: ejecuta las pruebas y verifica umbrales de cobertura.

## Sistema de diseño

Las reglas de color, componentes y estructura están en [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md).

## Documentación de entrega

- [Manual de usuario](docs/Manual_Usuario_AquaChile.md)
- [Especificación de requisitos](docs/Especificacion_Requisitos.md)
- [Informe técnico EFT](docs/Informe_Tecnico_EFT.md)
- [Registro de correcciones](docs/Registro_Correcciones_EFT.md)
- [Evidencia de pruebas y cobertura](docs/evidencias/cobertura/Informe_Cobertura.md) (se genera al ejecutar el script).
