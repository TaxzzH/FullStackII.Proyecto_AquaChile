import jwt from 'jsonwebtoken';

const getJwtSecret = () => process.env.JWT_SECRET || 'dev-secret-aquachile-cambiar-en-prod';

/**
 * Verifica el token JWT enviado en el header Authorization: Bearer <token>.
 */
export const autenticarJWT = (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const [esquema, token] = authHeader.split(' ');

  if (esquema !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Acceso no autorizado. Se requiere un token JWT válido.' });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());
    req.usuario = {
      id: payload.sub,
      nombre: payload.nombre,
      correo: payload.correo,
      rol: payload.rol,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Tu sesión expiró o el token no es válido. Vuelve a iniciar sesión.' });
  }
};

/**
 * Restringe el acceso a los roles internos indicados.
 */
export const requerirRol = (...rolesPermitidos) => (req, res, next) => {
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
