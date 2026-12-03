import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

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

export const eliminarCV = async (carpetaUnica) => {
  const rutaAbsoluta = resolverRuta(path.join(carpetaUnica, 'archivo'));
  await rm(path.dirname(rutaAbsoluta), { recursive: true, force: true });
};
