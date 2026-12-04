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

Al desplegar el backend, configura `UPLOADS_DIR` en un disco persistente y privado. En entornos de nube con sistema de archivos efímero se debe conectar almacenamiento de objetos persistente antes de recibir postulaciones reales. La conexión MySQL se configura mediante variables `DB_*`; para una base de datos en la nube usa `DB_SSL=true` y `DB_SKIP_CREATE=true` cuando corresponda.

## Pruebas

Desde `proyectoAquaChile`:

- `npm test`: ejecuta las pruebas unitarias con Vitest.
- `npm run coverage`: genera además el reporte de cobertura.

Desde `backendAquaChile`, `npm test` ejecuta las pruebas de backend con el ejecutor nativo de Node.js.

## Sistema de diseño

Las reglas de color, componentes y estructura están en [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md).
