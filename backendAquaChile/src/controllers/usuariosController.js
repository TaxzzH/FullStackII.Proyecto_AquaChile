import bcrypt from 'bcryptjs';
import { getPool } from '../config/db.js';

export const ROLES_USUARIO = ['Administrador', 'Analista', 'Evaluador', 'Jefatura'];

const texto = (valor) => String(valor ?? '').trim();
const idValido = (valor) =>
  /^\d+$/.test(String(valor)) && Number.isSafeInteger(Number(valor)) && Number(valor) > 0;
const booleanoValido = (valor) => [true, false, 1, 0, '1', '0', 'true', 'false'].includes(valor);
const comoBooleano = (valor) => valor === true || valor === 1 || valor === '1' || valor === 'true';

export const validarNuevoUsuario = (datos = {}) => {
  const { nombre, correo, password, rol } = datos;
  if (!texto(nombre) || !texto(correo) || !texto(password) || !texto(rol)) {
    return 'Nombre, correo, contraseña y rol son obligatorios.';
  }
  if (texto(nombre).length > 150) return 'El nombre no puede superar 150 caracteres.';
  if (texto(correo).length > 150 || !/^\S+@\S+\.\S+$/.test(texto(correo))) {
    return 'Ingresa un correo electrónico válido (máximo 150 caracteres).';
  }
  if (texto(password).length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (!ROLES_USUARIO.includes(rol)) return 'El rol seleccionado no es válido.';
  return null;
};

const CAMPOS_USUARIO = `
  SELECT id, nombre, correo, rol, activo, created_at AS creadoEn
  FROM usuarios
`;

export const listarUsuarios = async (req, res) => {
  try {
    const [usuarios] = await getPool().query(`${CAMPOS_USUARIO} ORDER BY nombre, id`);
    return res.json(usuarios);
  } catch (error) {
    console.error('Error al listar usuarios:', error);
    return res.status(500).json({ error: 'Error al consultar los usuarios.' });
  }
};

export const crearUsuario = async (req, res) => {
  try {
    const datos = req.body ?? {};
    const error = validarNuevoUsuario(datos);
    if (error) return res.status(400).json({ error });

    const passwordHash = await bcrypt.hash(texto(datos.password), 10);
    const [resultado] = await getPool().query(
      'INSERT INTO usuarios (nombre, correo, passwordHash, rol) VALUES (?, ?, ?, ?)',
      [texto(datos.nombre), texto(datos.correo).toLowerCase(), passwordHash, datos.rol]
    );
    return res.status(201).json({ success: true, id: resultado.insertId });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un usuario registrado con ese correo.' });
    }
    console.error('Error al crear usuario:', error);
    return res.status(500).json({ error: 'Error al crear el usuario.' });
  }
};

export const actualizarUsuario = async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ error: 'El identificador de usuario no es válido.' });
  }

  const datos = req.body ?? {};
  const campos = Object.keys(datos);
  if (campos.length === 0 || campos.some((campo) => !['rol', 'activo'].includes(campo))) {
    return res.status(400).json({ error: 'Solo se pueden actualizar el rol o el estado activo del usuario.' });
  }
  if (datos.rol !== undefined && !ROLES_USUARIO.includes(datos.rol)) {
    return res.status(400).json({ error: 'El rol seleccionado no es válido.' });
  }
  if (datos.activo !== undefined && !booleanoValido(datos.activo)) {
    return res.status(400).json({ error: 'El estado activo debe ser verdadero o falso.' });
  }

  const usuarioId = Number(req.params.id);
  if (usuarioId === Number(req.usuario.id) && (
    (datos.rol !== undefined && datos.rol !== 'Administrador') ||
    (datos.activo !== undefined && !comoBooleano(datos.activo))
  )) {
    return res.status(400).json({ error: 'No puedes cambiar tu propio rol ni desactivar tu cuenta.' });
  }

  let conexion;
  try {
    conexion = await getPool().getConnection();
    await conexion.beginTransaction();
    const [usuarios] = await conexion.query(
      'SELECT id, rol, activo FROM usuarios WHERE id = ? FOR UPDATE',
      [usuarioId]
    );
    if (usuarios.length === 0) {
      await conexion.rollback();
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const actual = usuarios[0];
    const nuevoRol = datos.rol ?? actual.rol;
    const nuevoEstado = datos.activo === undefined ? Boolean(actual.activo) : comoBooleano(datos.activo);
    const dejaDeSerAdministradorActivo =
      actual.rol === 'Administrador' && Boolean(actual.activo) &&
      (nuevoRol !== 'Administrador' || !nuevoEstado);

    if (dejaDeSerAdministradorActivo) {
      const [administradores] = await conexion.query(
        "SELECT id FROM usuarios WHERE rol = 'Administrador' AND activo = TRUE FOR UPDATE"
      );
      if (administradores.length <= 1) {
        await conexion.rollback();
        return res.status(409).json({ error: 'Debe mantenerse al menos un Administrador activo.' });
      }
    }

    await conexion.query(
      'UPDATE usuarios SET rol = ?, activo = ? WHERE id = ?',
      [nuevoRol, nuevoEstado, usuarioId]
    );
    await conexion.commit();
    return res.json({ success: true });
  } catch (error) {
    if (conexion) {
      try {
        await conexion.rollback();
      } catch (rollbackError) {
        console.error('Error al revertir la actualización del usuario:', rollbackError);
      }
    }
    console.error('Error al actualizar usuario:', error);
    return res.status(500).json({ error: 'Error al actualizar el usuario.' });
  } finally {
    conexion?.release();
  }
};

export const eliminarUsuario = async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ error: 'El identificador de usuario no es válido.' });
  }

  const usuarioId = Number(req.params.id);
  if (usuarioId === Number(req.usuario.id)) {
    return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta.' });
  }

  let conexion;
  try {
    conexion = await getPool().getConnection();
    await conexion.beginTransaction();
    const [usuarios] = await conexion.query(
      'SELECT id, rol, activo FROM usuarios WHERE id = ? FOR UPDATE',
      [usuarioId]
    );
    if (usuarios.length === 0) {
      await conexion.rollback();
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const usuario = usuarios[0];
    if (usuario.rol === 'Administrador' && Boolean(usuario.activo)) {
      const [administradores] = await conexion.query(
        "SELECT id FROM usuarios WHERE rol = 'Administrador' AND activo = TRUE FOR UPDATE"
      );
      if (administradores.length <= 1) {
        await conexion.rollback();
        return res.status(409).json({ error: 'Debe mantenerse al menos un Administrador activo.' });
      }
    }

    await conexion.query('DELETE FROM usuarios WHERE id = ?', [usuarioId]);
    await conexion.commit();
    return res.json({ success: true });
  } catch (error) {
    if (conexion) {
      try {
        await conexion.rollback();
      } catch (rollbackError) {
        console.error('Error al revertir la eliminación del usuario:', rollbackError);
      }
    }
    console.error('Error al eliminar usuario:', error);
    return res.status(500).json({ error: 'Error al eliminar el usuario.' });
  } finally {
    conexion?.release();
  }
};
