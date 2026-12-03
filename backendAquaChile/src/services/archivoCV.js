import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { descargarDeDrive, driveConfigurado, eliminarDeDrive, guardarCVEnDrive } from './googleDrive.js';

// Con credenciales de Google Drive en el .env los CV van a Drive (una carpeta por postulante).
// Sin ellas se guardan en disco, en UPLOADS_DIR. En la base de datos, el prefijo "drive:" marca los CV de Drive.
const PREFIJO_DRIVE = 'drive:';
const esDeDrive = (valor) => typeof valor === 'string' && valor.startsWith(PREFIJO_DRIVE);
const idDeDrive = (valor) => valor.slice(PREFIJO_DRIVE.length);

const directorioBase = path.resolve(process.env.UPLOADS_DIR || 'uploads/cvs');

const normalizarNombre = (nombre) =>
  String(nombre ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'postulante';

const resolverRuta = (rutaRelativa) => {
  if (typeof rutaRelativa !== 'string' || !rutaRelativa.trim()) {
    throw new Error('La ruta del CV no es válida.');
  }

  const ruta = path.resolve(directorioBase, rutaRelativa);
  const relativa = path.relative(directorioBase, ruta);
  if (!relativa || relativa.startsWith('..') || path.isAbsolute(relativa)) {
    throw new Error('La ruta del CV está fuera del almacenamiento privado.');
  }
  return ruta;
};

export const guardarCV = async ({ archivo, nombrePostulante }) => {
  const idUnico = randomUUID();
  const carpetaUnica = `${normalizarNombre(nombrePostulante)}-${idUnico}`;
  const extension = path.extname(archivo.originalname).toLowerCase();
  const nombreArchivo = `${idUnico}${extension}`;
  const clave = `${carpetaUnica}/${nombreArchivo}`;

  if (driveConfigurado()) {
    const { carpetaId, archivoId } = await guardarCVEnDrive({
      nombreCarpeta: carpetaUnica,
      nombreArchivo,
      tipo: archivo.mimetype || 'application/octet-stream',
      contenido: archivo.buffer,
    });
    return { carpetaUnica: `${PREFIJO_DRIVE}${carpetaId}`, rutaRelativa: `${PREFIJO_DRIVE}${archivoId}` };
  }

  const rutaAbsoluta = resolverRuta(clave);

  await mkdir(path.dirname(rutaAbsoluta), { recursive: true });
  try {
    await writeFile(rutaAbsoluta, archivo.buffer, { flag: 'wx' });
  } catch (error) {
    await rm(path.dirname(rutaAbsoluta), { recursive: true, force: true });
    throw error;
  }

  return { carpetaUnica, rutaRelativa: clave };
};

export const obtenerRutaCV = (rutaRelativa) => resolverRuta(rutaRelativa);

// Entrega el contenido del CV, venga de Drive o del disco local
export const leerCV = async (cvRuta) => {
  if (esDeDrive(cvRuta)) return descargarDeDrive(idDeDrive(cvRuta));
  try {
    return await readFile(resolverRuta(cvRuta));
  } catch (error) {
    if (error.code === 'ENOENT') error.noEncontrado = true;
    throw error;
  }
};

export const eliminarCV = async (carpetaUnica) => {
  if (esDeDrive(carpetaUnica)) return eliminarDeDrive(idDeDrive(carpetaUnica));
  const rutaAbsoluta = resolverRuta(path.join(carpetaUnica, 'archivo'));
  await rm(path.dirname(rutaAbsoluta), { recursive: true, force: true });
};
