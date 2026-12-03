import jwt from 'jsonwebtoken';
import { getPool } from '../config/db.js';

const getJwtSecret = () => process.env.JWT_SECRET || 'dev-secret-aquachile-cambiar-en-prod';

const buscarUsuarioActual = async (id) => {
  const [usuarios] = await getPool().query(
    'SELECT id, nombre, correo, rol, activo FROM usuarios WHERE id = ?',
    [id]
  );
  return usuarios[0];
};

export const crearAutenticadorJWT = (cargarUsuario = buscarUsuarioActual) =>
  async (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const [esquema, token] = authHeader.split(' ');

    if (esquema !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Acceso no autorizado. Se requiere un token JWT válido.' });
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch {
      return res.status(401).json({ error: 'Tu sesión expiró o el token no es válido. Vuelve a iniciar sesión.' });
    }
    if (!/^[1-9]\d*$/.test(String(payload.sub ?? ''))) {
      return res.status(401).json({ error: 'Tu sesión expiró o el token no es válido. Vuelve a iniciar sesión.' });
    }

    let usuario;
    try {
      usuario = await cargarUsuario(payload.sub);
    } catch (error) {
      console.error('Error al verificar el usuario autenticado:', error);
      return res.status(503).json({ error: 'No se pudo verificar tu sesión. Intenta nuevamente.' });
    }

    if (!usuario || !usuario.activo) {
      return res.status(401).json({ error: 'Esta cuenta ya no está activa. Vuelve a iniciar sesión.' });
    }
    req.usuario = {
      id: usuario.id,
      nombre: usuario.nombre,
      correo: usuario.correo,
      rol: usuario.rol,
    };
    return next();
  };

/**
 * Verifica el JWT y obtiene el rol y estado actuales del usuario desde la base de datos.
 * Así los cambios de rol y las desactivaciones invalidan de inmediato las sesiones abiertas.
 */
export const autenticarJWT = crearAutenticadorJWT();

/**
 * Restringe el acceso a los roles internos indicados.
 */
export const requerirRol = (...rolesPermitidos) => {
  const middleware = (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({ error: 'Acceso no autorizado.' });
    }
    if (!rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({
        error: `El rol (${req.usuario.rol}) no tiene permisos para realizar esta acción.`,
      });
    }
    return next();
  };
  middleware.rolesPermitidos = [...rolesPermitidos];
  return middleware;
};
