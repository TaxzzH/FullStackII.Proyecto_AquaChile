import { getPool } from '../config/db.js';

const MODALIDADES = ['Presencial', 'Híbrida', 'Remota'];
const CAMPOS_REQUERIDOS = [
  'cargo',
  'categoria',
  'ubicacion',
  'modalidad',
  'fechaPublicacion',
  'cupos',
  'descripcion',
  'funciones',
  'requisitos',
  'beneficios',
  'sueldo',
];

const texto = (valor) => String(valor ?? '').trim();
const esFechaISO = (valor) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [anio, mes, dia] = valor.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
};
const esPublicada = (valor) => valor === true || valor === 1 || valor === '1' || valor === 'true';
const esBooleano = (valor) =>
  [true, false, 1, 0, '1', '0', 'true', 'false'].includes(valor);
const idValido = (valor) => /^\d+$/.test(String(valor)) && Number(valor) > 0;

export const validarOferta = (datos) => {
  for (const campo of CAMPOS_REQUERIDOS) {
    if (!texto(datos[campo])) return `El campo "${campo}" es obligatorio.`;
  }

  const limites = { cargo: 150, categoria: 100, ubicacion: 150, sueldo: 120 };
  for (const [campo, limite] of Object.entries(limites)) {
    if (texto(datos[campo]).length > limite) {
      return `El campo "${campo}" no puede superar ${limite} caracteres.`;
    }
  }
  if (!MODALIDADES.includes(datos.modalidad)) {
    return `La modalidad debe ser una de estas opciones: ${MODALIDADES.join(', ')}.`;
  }
  if (!esFechaISO(String(datos.fechaPublicacion))) {
    return 'La fecha de publicación debe tener formato AAAA-MM-DD.';
  }
  const cupos = Number(datos.cupos);
  if (!Number.isInteger(cupos) || cupos < 1 || cupos > 2147483647) {
    return 'Los cupos deben ser un número entero positivo válido.';
  }
  if (datos.publicada !== undefined && !esBooleano(datos.publicada)) {
    return 'El estado de publicación debe ser verdadero o falso.';
  }

  return null;
};

const valoresOferta = (datos) => [
  texto(datos.cargo),
  texto(datos.categoria),
  texto(datos.ubicacion),
  datos.modalidad,
  datos.fechaPublicacion,
  Number(datos.cupos),
  texto(datos.descripcion),
  texto(datos.funciones),
  texto(datos.requisitos),
  texto(datos.beneficios),
  texto(datos.sueldo),
];

const SELECT_OFERTA = `
  SELECT id, cargo, categoria, ubicacion, modalidad,
    DATE_FORMAT(fechaPublicacion, '%Y-%m-%d') AS fechaPublicacion,
    cupos, descripcion, funciones, requisitos, beneficios, sueldo, publicada
  FROM ofertas
`;

export const listarOfertasPublicadas = async (req, res) => {
  try {
    const termino = texto(req.query.q);
    const categoria = texto(req.query.categoria);
    const condiciones = ['publicada = TRUE'];
    const parametros = [];

    if (termino) {
      condiciones.push('(cargo LIKE ? OR categoria LIKE ? OR ubicacion LIKE ?)');
      const patron = `%${termino}%`;
      parametros.push(patron, patron, patron);
    }
    if (categoria) {
      condiciones.push('categoria = ?');
      parametros.push(categoria);
    }

    const [ofertas] = await getPool().query(
      `${SELECT_OFERTA} WHERE ${condiciones.join(' AND ')} ORDER BY fechaPublicacion DESC, id DESC`,
      parametros
    );
    return res.json(ofertas);
  } catch (error) {
    console.error('Error al listar ofertas públicas:', error);
    return res.status(500).json({ error: 'Error al consultar las ofertas publicadas.' });
  }
};

export const obtenerOfertaPublicada = async (req, res) => {
  try {
    if (!idValido(req.params.id)) return res.status(400).json({ error: 'El identificador de oferta no es válido.' });

    const [ofertas] = await getPool().query(
      `${SELECT_OFERTA} WHERE id = ? AND publicada = TRUE`,
      [req.params.id]
    );
    if (ofertas.length === 0) return res.status(404).json({ error: 'Oferta no encontrada.' });
    return res.json(ofertas[0]);
  } catch (error) {
    console.error('Error al consultar oferta pública:', error);
    return res.status(500).json({ error: 'Error al consultar la oferta.' });
  }
};

export const listarOfertas = async (req, res) => {
  try {
    const [ofertas] = await getPool().query(`${SELECT_OFERTA} ORDER BY fechaPublicacion DESC, id DESC`);
    return res.json(ofertas);
  } catch (error) {
    console.error('Error al listar ofertas:', error);
    return res.status(500).json({ error: 'Error al consultar las ofertas.' });
  }
};

export const obtenerOferta = async (req, res) => {
  try {
    if (!idValido(req.params.id)) return res.status(400).json({ error: 'El identificador de oferta no es válido.' });

    const [ofertas] = await getPool().query(`${SELECT_OFERTA} WHERE id = ?`, [req.params.id]);
    if (ofertas.length === 0) return res.status(404).json({ error: 'Oferta no encontrada.' });
    return res.json(ofertas[0]);
  } catch (error) {
    console.error('Error al consultar oferta:', error);
    return res.status(500).json({ error: 'Error al consultar la oferta.' });
  }
};

export const crearOferta = async (req, res) => {
  try {
    const datos = req.body ?? {};
    const error = validarOferta(datos);
    if (error) return res.status(400).json({ error });

    const [resultado] = await getPool().query(
      `INSERT INTO ofertas
        (cargo, categoria, ubicacion, modalidad, fechaPublicacion, cupos, descripcion,
         funciones, requisitos, beneficios, sueldo, publicada, creadoPor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...valoresOferta(datos), esPublicada(datos.publicada), req.usuario.id]
    );
    return res.status(201).json({ success: true, id: resultado.insertId });
  } catch (error) {
    console.error('Error al crear oferta:', error);
    return res.status(500).json({ error: 'Error al crear la oferta.' });
  }
};

export const actualizarOferta = async (req, res) => {
  try {
    if (!idValido(req.params.id)) return res.status(400).json({ error: 'El identificador de oferta no es válido.' });
    const datos = req.body ?? {};
    const error = validarOferta(datos);
    if (error) return res.status(400).json({ error });

    const [resultado] = await getPool().query(
      `UPDATE ofertas
       SET cargo = ?, categoria = ?, ubicacion = ?, modalidad = ?, fechaPublicacion = ?,
           cupos = ?, descripcion = ?, funciones = ?, requisitos = ?, beneficios = ?,
           sueldo = ?, publicada = ?
       WHERE id = ?`,
      [...valoresOferta(datos), esPublicada(datos.publicada), req.params.id]
    );
    if (resultado.affectedRows === 0) {
      const [existentes] = await getPool().query('SELECT id FROM ofertas WHERE id = ?', [req.params.id]);
      if (existentes.length === 0) return res.status(404).json({ error: 'Oferta no encontrada.' });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('Error al actualizar oferta:', error);
    return res.status(500).json({ error: 'Error al actualizar la oferta.' });
  }
};

export const eliminarOferta = async (req, res) => {
  let conexion;
  try {
    if (!idValido(req.params.id)) return res.status(400).json({ error: 'El identificador de oferta no es válido.' });

    conexion = await getPool().getConnection();
    await conexion.beginTransaction();
    const [existentes] = await conexion.query(
      'SELECT id FROM ofertas WHERE id = ? FOR UPDATE',
      [req.params.id]
    );
    if (existentes.length === 0) {
      await conexion.rollback();
      return res.status(404).json({ error: 'Oferta no encontrada.' });
    }

    const [postulaciones] = await conexion.query(
      'SELECT COUNT(*) AS total FROM postulaciones WHERE ofertaId = ?',
      [req.params.id]
    );
    if (Number(postulaciones[0].total) > 0) {
      await conexion.rollback();
      return res.status(409).json({ error: 'La oferta tiene postulaciones asociadas. Despublícala para conservar su historial.' });
    }

    await conexion.query('DELETE FROM ofertas WHERE id = ?', [req.params.id]);
    await conexion.commit();
    return res.json({ success: true });
  } catch (error) {
    if (conexion) {
      try {
        await conexion.rollback();
      } catch (rollbackError) {
        console.error('Error al revertir la eliminación de oferta:', rollbackError);
      }
    }
    console.error('Error al eliminar oferta:', error);
    return res.status(500).json({ error: 'Error al eliminar la oferta.' });
  } finally {
    conexion?.release();
  }
};
