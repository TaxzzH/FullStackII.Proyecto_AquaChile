import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getPool } from '../config/db.js';

const getJwtSecret = () => process.env.JWT_SECRET || 'dev-secret-aquachile-cambiar-en-prod';
const getJwtExpiresIn = () => process.env.JWT_EXPIRES_IN || '8h';

export const login = async (req, res) => {
  try {
    const correo = String(req.body?.correo ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!correo || !password) {
      return res.status(400).json({ error: 'Debes ingresar correo y contraseña.' });
    }

    const [filas] = await getPool().query(
      'SELECT id, nombre, correo, passwordHash, rol, activo FROM usuarios WHERE correo = ?',
      [correo]
    );

    if (filas.length === 0) {
      return res.status(401).json({ error: 'Credenciales inválidas.' });
    }

    const usuario = filas[0];
    if (!usuario.activo) {
      return res.status(403).json({ error: 'Esta cuenta se encuentra desactivada.' });
    }

    const passwordValida = await bcrypt.compare(password, usuario.passwordHash);
    if (!passwordValida) {
      return res.status(401).json({ error: 'Credenciales inválidas.' });
    }

    const datosUsuario = {
      id: usuario.id,
      nombre: usuario.nombre,
      correo: usuario.correo,
      rol: usuario.rol,
    };

    const token = jwt.sign(
      { sub: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol: usuario.rol },
      getJwtSecret(),
      { expiresIn: getJwtExpiresIn() }
    );

    return res.json({ token, usuario: datosUsuario });
  } catch (error) {
    console.error('Error en login:', error);
    return res.status(500).json({ error: 'Error al iniciar sesión.' });
  }
};

export const listarUsuariosDemo = async (req, res) => {
  try {
    const [usuarios] = await getPool().query(
      `SELECT id, nombre, correo, rol
       FROM usuarios
       WHERE activo = TRUE
         AND correo IN (?, ?, ?, ?, ?, ?)
       ORDER BY nombre, id`,
      [
        'paula@aquachile.cl',
        'sofia@aquachile.cl',
        'juan@aquachile.cl',
        'camila@aquachile.cl',
        'rodrigo@aquachile.cl',
        'marta@aquachile.cl',
      ]
    );
    return res.json(usuarios);
  } catch (error) {
    console.error('Error al listar usuarios para ingreso de prueba:', error);
    return res.status(500).json({ error: 'Error al consultar los usuarios de prueba.' });
  }
};

export const perfil = async (req, res) => {
  return res.json({ usuario: req.usuario });
};
