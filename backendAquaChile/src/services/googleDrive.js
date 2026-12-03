// Almacenamiento de CV en Google Drive (API REST v3) con fetch nativo, sin paquetes extra.
// Usa un refresh token OAuth con el permiso drive.file: la app solo ve las carpetas y archivos que ella creó.
// Las credenciales viven solo en el .env del backend; el navegador nunca accede a Drive directamente.

const URL_TOKEN = 'https://oauth2.googleapis.com/token';
const URL_DRIVE = 'https://www.googleapis.com/drive/v3/files';
const URL_SUBIDA = 'https://www.googleapis.com/upload/drive/v3/files';
const TIPO_CARPETA = 'application/vnd.google-apps.folder';
export const NOMBRE_CARPETA_RAIZ = 'AquaChile - CVs de postulantes';

let fetchDrive = (...args) => fetch(...args);
let tokenEnCache = null;
let carpetaRaizEnCache = null;

// Solo para pruebas: reemplaza fetch y limpia el estado guardado en memoria
export const establecerFetchDrive = (fn) => {
  fetchDrive = fn;
  tokenEnCache = null;
  carpetaRaizEnCache = null;
};

export const driveConfigurado = () =>
  Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN
  );

export class ErrorDrive extends Error {}

const leerRespuesta = async (respuesta, accion) => {
  const cuerpo = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    throw new ErrorDrive(`Google Drive no pudo ${accion} (${respuesta.status}): ${cuerpo?.error?.message ?? cuerpo?.error ?? 'sin detalle'}`);
  }
  return cuerpo;
};

// Cambia el refresh token por un token de acceso (dura ~1 hora) y lo reutiliza mientras sea válido
const obtenerTokenAcceso = async () => {
  if (tokenEnCache && tokenEnCache.venceEn > Date.now()) return tokenEnCache.valor;

  const respuesta = await fetchDrive(URL_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_DRIVE_CLIENT_ID,
      client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const cuerpo = await leerRespuesta(respuesta, 'renovar el acceso');
  tokenEnCache = { valor: cuerpo.access_token, venceEn: Date.now() + (Number(cuerpo.expires_in) - 60) * 1000 };
  return tokenEnCache.valor;
};

const pedirDrive = async (url, opciones) => {
  const token = await obtenerTokenAcceso();
  return fetchDrive(url, {
    ...opciones,
    headers: { ...opciones?.headers, Authorization: `Bearer ${token}` },
  });
};

const crearCarpeta = async (nombre, padreId) => {
  const respuesta = await pedirDrive(
    `${URL_DRIVE}?fields=id,name`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nombre, mimeType: TIPO_CARPETA, ...(padreId ? { parents: [padreId] } : {}) }),
    }
  );
  return leerRespuesta(respuesta, 'crear la carpeta');
};

// Carpeta raíz: la indicada en GOOGLE_DRIVE_CARPETA_ID o una que la app crea la primera vez
const obtenerCarpetaRaiz = async () => {
  if (process.env.GOOGLE_DRIVE_CARPETA_ID) return process.env.GOOGLE_DRIVE_CARPETA_ID;
  if (carpetaRaizEnCache) return carpetaRaizEnCache;

  const consulta = `name = '${NOMBRE_CARPETA_RAIZ}' and mimeType = '${TIPO_CARPETA}' and trashed = false`;
  const respuesta = await pedirDrive(
    `${URL_DRIVE}?q=${encodeURIComponent(consulta)}&fields=files(id,name)&spaces=drive`,
    { method: 'GET' }
  );
  const { files } = await leerRespuesta(respuesta, 'buscar la carpeta de CV');
  carpetaRaizEnCache = files?.[0]?.id ?? (await crearCarpeta(NOMBRE_CARPETA_RAIZ)).id;
  return carpetaRaizEnCache;
};

const subirArchivo = async ({ carpetaId, nombre, tipo, contenido }) => {
  const limite = `aquachile-${Date.now()}`;
  const cuerpo = Buffer.concat([
    Buffer.from(
      `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
        `${JSON.stringify({ name: nombre, parents: [carpetaId] })}\r\n` +
        `--${limite}\r\nContent-Type: ${tipo}\r\n\r\n`
    ),
    contenido,
    Buffer.from(`\r\n--${limite}--`),
  ]);
  const respuesta = await pedirDrive(`${URL_SUBIDA}?uploadType=multipart&fields=id,name`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
    body: cuerpo,
  });
  return leerRespuesta(respuesta, 'subir el CV');
};

/**
 * Crea la carpeta del postulante dentro de la carpeta raíz y sube su CV.
 * Retorna los identificadores de Drive de la carpeta y del archivo.
 */
export const guardarCVEnDrive = async ({ nombreCarpeta, nombreArchivo, tipo, contenido }) => {
  const raizId = await obtenerCarpetaRaiz();
  const carpeta = await crearCarpeta(nombreCarpeta, raizId);
  try {
    const archivo = await subirArchivo({ carpetaId: carpeta.id, nombre: nombreArchivo, tipo, contenido });
    return { carpetaId: carpeta.id, archivoId: archivo.id };
  } catch (error) {
    await eliminarDeDrive(carpeta.id).catch(() => {});
    throw error;
  }
};

export const descargarDeDrive = async (archivoId) => {
  const respuesta = await pedirDrive(`${URL_DRIVE}/${encodeURIComponent(archivoId)}?alt=media`, { method: 'GET' });
  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => null);
    const error = new ErrorDrive(`Google Drive no pudo entregar el CV (${respuesta.status}): ${cuerpo?.error?.message ?? 'sin detalle'}`);
    error.noEncontrado = respuesta.status === 404;
    throw error;
  }
  return Buffer.from(await respuesta.arrayBuffer());
};

export const eliminarDeDrive = async (id) => {
  const respuesta = await pedirDrive(`${URL_DRIVE}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!respuesta.ok && respuesta.status !== 404) await leerRespuesta(respuesta, 'eliminar la carpeta');
};
