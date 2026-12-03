import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

// 1. Configuración de credenciales de conexión (compatible con Laragon local y MySQL en la nube)
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  port: Number(process.env.DB_PORT) || 3306,
  ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
};

const DB_NAME = process.env.DB_NAME || 'aquachile_db';
const DB_SKIP_CREATE = process.env.DB_SKIP_CREATE === 'true';

// Pool de conexiones reutilizables para el servidor
let pool;

export const initDB = async () => {
  try {
    // Paso 1: En local (Laragon) asegura que la BD exista; en la nube suele venir pre-creada
    if (!DB_SKIP_CREATE) {
      try {
        const tempConnection = await mysql.createConnection(dbConfig);
        await tempConnection.query(
          `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
        );
        await tempConnection.end();
      } catch (createErr) {
        console.warn(`⚠️ Omitiendo CREATE DATABASE (${createErr.message}). Conectando directo a [${DB_NAME}]...`);
      }
    }

    // Paso 2: Crear el Pool conectado directamente a la base de datos de AquaChile
    pool = mysql.createPool({
      ...dbConfig,
      database: DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });

    // Paso 3: Crear tabla de usuarios internos para autenticación JWT y roles
    await pool.query(`
      CREATE TABLE IF NOT EXISTS usuarios (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(150) NOT NULL,
        correo VARCHAR(150) NOT NULL UNIQUE,
        passwordHash VARCHAR(255) NOT NULL,
        rol ENUM('Administrador', 'Analista', 'Evaluador', 'Jefatura') NOT NULL,
        activo BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Paso 4: Crear tabla de ofertas laborales
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ofertas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        cargo VARCHAR(150) NOT NULL,
        categoria VARCHAR(100) NOT NULL,
        ubicacion VARCHAR(150) NOT NULL,
        modalidad ENUM('Presencial', 'Híbrida', 'Remota') NOT NULL DEFAULT 'Presencial',
        fechaPublicacion DATE NOT NULL,
        cupos INT NOT NULL DEFAULT 1,
        descripcion TEXT NOT NULL,
        funciones TEXT NOT NULL,
        requisitos TEXT NOT NULL,
        beneficios TEXT NOT NULL,
        sueldo VARCHAR(120) NOT NULL,
        publicada BOOLEAN NOT NULL DEFAULT TRUE,
        creadoPor INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (creadoPor) REFERENCES usuarios(id) ON DELETE SET NULL
      );
    `);

    // Paso 5: Crear tabla de candidatos si no existe
    await pool.query(`
      CREATE TABLE IF NOT EXISTS candidatos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(150) NOT NULL,
        correo VARCHAR(150) NOT NULL UNIQUE,
        telefono VARCHAR(50) NOT NULL,
        cargo VARCHAR(150) NOT NULL,
        familiaCargo VARCHAR(100) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Paso 6: Crear tabla de solicitudes de evaluación
    await pool.query(`
      CREATE TABLE IF NOT EXISTS solicitudes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        candidatoId INT NOT NULL,
        cargo VARCHAR(150) NOT NULL,
        familiaCargo VARCHAR(100) NOT NULL,
        fechaSolicitud DATE NOT NULL,
        estado ENUM('Pendiente', 'En proceso', 'Finalizada', 'Rechazada') NOT NULL DEFAULT 'Pendiente',
        evaluador VARCHAR(150) DEFAULT 'Juan Pérez',
        fechaEvaluacion DATE DEFAULT NULL,
        observaciones TEXT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (candidatoId) REFERENCES candidatos(id) ON DELETE CASCADE
      );
    `);

    // Paso 7: Crear tabla de postulaciones (vincula oferta, candidato, solicitud y CV)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS postulaciones (
        id INT AUTO_INCREMENT PRIMARY KEY,
        ofertaId INT NULL,
        candidatoId INT NOT NULL,
        solicitudId INT NOT NULL,
        carpetaUnica VARCHAR(255) DEFAULT NULL,
        cvNombreOriginal VARCHAR(255) DEFAULT NULL,
        cvRuta VARCHAR(500) DEFAULT NULL,
        cvMimeType VARCHAR(120) DEFAULT NULL,
        cvTamano INT DEFAULT NULL,
        fechaPostulacion DATE NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (ofertaId) REFERENCES ofertas(id) ON DELETE SET NULL,
        FOREIGN KEY (candidatoId) REFERENCES candidatos(id) ON DELETE CASCADE,
        FOREIGN KEY (solicitudId) REFERENCES solicitudes(id) ON DELETE CASCADE
      );
    `);

    // Paso 8: Sembrar usuarios internos si la tabla está vacía
    const [usuariosCount] = await pool.query('SELECT COUNT(*) as total FROM usuarios');
    if (usuariosCount[0].total === 0) {
      await sembrarUsuariosIniciales();
    }

    // Paso 9: Sembrar ofertas iniciales si la tabla está vacía
    const [ofertasCount] = await pool.query('SELECT COUNT(*) as total FROM ofertas');
    if (ofertasCount[0].total === 0) {
      await sembrarOfertasIniciales();
    }

    // Paso 10: Poblar con datos iniciales si la tabla de candidatos está vacía
    const [candidatosCount] = await pool.query('SELECT COUNT(*) as total FROM candidatos');
    if (candidatosCount[0].total === 0) {
      await sembrarDatosIniciales();
    }

    console.log(`✅ Base de datos [${DB_NAME}] y tablas listas en MySQL.`);
  } catch (error) {
    console.error('❌ Error al inicializar la base de datos:', error.message);
    throw error;
  }
};

export const sembrarUsuariosIniciales = async () => {
  const passwordHash = await bcrypt.hash('AquaChile2026!', 10);
  const usuarios = [
    { nombre: 'Paula Reyes', correo: 'paula@aquachile.cl', rol: 'Administrador' },
    { nombre: 'Sofía Lagos', correo: 'sofia@aquachile.cl', rol: 'Analista' },
    { nombre: 'Juan Pérez', correo: 'juan@aquachile.cl', rol: 'Evaluador' },
    { nombre: 'Camila Fuentes', correo: 'camila@aquachile.cl', rol: 'Evaluador' },
    { nombre: 'Rodrigo Vera', correo: 'rodrigo@aquachile.cl', rol: 'Evaluador' },
    { nombre: 'Marta Díaz', correo: 'marta@aquachile.cl', rol: 'Jefatura' },
  ];

  for (const u of usuarios) {
    await pool.query(
      'INSERT IGNORE INTO usuarios (nombre, correo, passwordHash, rol) VALUES (?, ?, ?, ?)',
      [u.nombre, u.correo, passwordHash, u.rol]
    );
  }
};

export const sembrarOfertasIniciales = async () => {
  const ofertas = [
    {
      cargo: 'Operador de Planta',
      categoria: 'Operaciones',
      ubicacion: 'Puerto Montt, Región de Los Lagos',
      modalidad: 'Presencial',
      fechaPublicacion: '2026-10-15',
      cupos: 4,
      descripcion: 'Apoyo operativo en líneas de proceso primario y secundario en planta de salmones.',
      funciones: 'Operar maquinaria de línea, cumplir estándares de inocuidad alimentaria y registrar controles de turno.',
      requisitos: 'Enseñanza media completa, disponibilidad para turnos rotativos y deseable experiencia en planta.',
      beneficios: 'Bus de acercamiento, casino, seguro complementario de salud y aguinaldos.',
      sueldo: '$750.000 - $850.000 líquido',
      publicada: true,
    },
    {
      cargo: 'Analista de Calidad',
      categoria: 'Calidad',
      ubicacion: 'Quellón, Chiloé',
      modalidad: 'Presencial',
      fechaPublicacion: '2026-10-18',
      cupos: 2,
      descripcion: 'Supervisión y control de parámetros HACCP y normativas sanitarias de exportación.',
      funciones: 'Realizar muestreos en línea, validar registros de trazabilidad y emitir reportes de desviaciones.',
      requisitos: 'Técnico o Ingeniero en Alimentos, Acuicultura o afín; manejo de normas BRC/HACCP.',
      beneficios: 'Seguro de salud, bono de desempeño trimestral y capacitación continua.',
      sueldo: '$1.100.000 - $1.300.000 líquido',
      publicada: true,
    },
    {
      cargo: 'Analista de Control de Gestión',
      categoria: 'Administración',
      ubicacion: 'Puerto Varas / Santiago',
      modalidad: 'Híbrida',
      fechaPublicacion: '2026-10-20',
      cupos: 1,
      descripcion: 'Consolidación de KPIs productivos y financieros para gerencia de operaciones.',
      funciones: 'Elaborar tableros de control, analizar desviaciones presupuestarias y automatizar reportes.',
      requisitos: 'Ingeniería Comercial o Civil Industrial, Excel avanzado y Power BI.',
      beneficios: 'Modalidad híbrida 3x2, seguro complementario y bono anual.',
      sueldo: '$1.600.000 - $1.900.000 líquido',
      publicada: true,
    },
  ];

  for (const o of ofertas) {
    await pool.query(
      `INSERT INTO ofertas
        (cargo, categoria, ubicacion, modalidad, fechaPublicacion, cupos, descripcion, funciones, requisitos, beneficios, sueldo, publicada)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        o.cargo, o.categoria, o.ubicacion, o.modalidad, o.fechaPublicacion, o.cupos,
        o.descripcion, o.funciones, o.requisitos, o.beneficios, o.sueldo, o.publicada,
      ]
    );
  }
};

// Función para poblar datos de prueba iniciales
export const sembrarDatosIniciales = async () => {
  console.log('🌱 Poblando base de datos con registros iniciales...');

  // Limpiar tablas en orden respetando llaves foráneas (sin borrar usuarios para mantener sesiones activas)
  await pool.query('DELETE FROM postulaciones');
  await pool.query('DELETE FROM solicitudes');
  await pool.query('DELETE FROM candidatos');
  await pool.query('ALTER TABLE postulaciones AUTO_INCREMENT = 1');
  await pool.query('ALTER TABLE solicitudes AUTO_INCREMENT = 1');
  await pool.query('ALTER TABLE candidatos AUTO_INCREMENT = 1');

  const candidatos = [
    { nombre: 'María González', correo: 'mgonzalez@ejemplo.cl', telefono: '+56 9 1234 5678', cargo: 'Operador de Planta', familiaCargo: 'Operaciones' },
    { nombre: 'Carlos Rojas', correo: 'crojas@ejemplo.cl', telefono: '+56 9 8765 4321', cargo: 'Analista de Calidad', familiaCargo: 'Calidad' },
    { nombre: 'Andrea Soto', correo: 'asoto@ejemplo.cl', telefono: '+56 9 5555 4444', cargo: 'Jefe de Turno', familiaCargo: 'Operaciones' },
    { nombre: 'Felipe Morales', correo: 'fmorales@ejemplo.cl', telefono: '+56 9 3333 2222', cargo: 'Técnico Mantenimiento', familiaCargo: 'Mantenimiento' },
  ];

  for (const c of candidatos) {
    const [res] = await pool.query(
      'INSERT INTO candidatos (nombre, correo, telefono, cargo, familiaCargo) VALUES (?, ?, ?, ?, ?)',
      [c.nombre, c.correo, c.telefono, c.cargo, c.familiaCargo]
    );
    const candidatoId = res.insertId;

    if (c.nombre === 'María González') {
      await pool.query(
        'INSERT INTO solicitudes (candidatoId, cargo, familiaCargo, fechaSolicitud, estado, evaluador) VALUES (?, ?, ?, ?, ?, ?)',
        [candidatoId, c.cargo, c.familiaCargo, '2026-10-20', 'Pendiente', 'Juan Pérez']
      );
    } else if (c.nombre === 'Carlos Rojas') {
      await pool.query(
        'INSERT INTO solicitudes (candidatoId, cargo, familiaCargo, fechaSolicitud, estado, evaluador) VALUES (?, ?, ?, ?, ?, ?)',
        [candidatoId, c.cargo, c.familiaCargo, '2026-10-22', 'Pendiente', 'Juan Pérez']
      );
    } else if (c.nombre === 'Andrea Soto') {
      await pool.query(
        'INSERT INTO solicitudes (candidatoId, cargo, familiaCargo, fechaSolicitud, estado, evaluador, fechaEvaluacion, observaciones) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [candidatoId, c.cargo, c.familiaCargo, '2026-10-18', 'En proceso', 'Juan Pérez', '2026-10-25', 'Entrevista técnica completada. Pendiente informe psicolaboral.']
      );
    } else if (c.nombre === 'Felipe Morales') {
      await pool.query(
        'INSERT INTO solicitudes (candidatoId, cargo, familiaCargo, fechaSolicitud, estado, evaluador, fechaEvaluacion, observaciones) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [candidatoId, c.cargo, c.familiaCargo, '2026-10-15', 'Finalizada', 'Juan Pérez', '2026-10-21', 'Aprobado. Perfil compatible con el cargo y competencias requeridas.']
      );
    }
  }
};

export const getPool = () => {
  if (!pool) {
    throw new Error('La base de datos no ha sido inicializada. Llama a initDB() primero.');
  }
  return pool;
};
