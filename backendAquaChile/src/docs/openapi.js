// Especificación OpenAPI 3 de la API de AquaChile.
// Se sirve en /api-docs (Swagger UI) y en /api/openapi.json.
// Cada ruta de src/routes/api.js debe estar documentada aquí: lo comprueba src/testing/openapi.test.js.

// ---------- Respuestas reutilizables ----------
const error = (descripcion, mensaje) => ({
  description: descripcion,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' }, example: { error: mensaje } } },
});

const E400 = (mensaje) => error('Datos inválidos', mensaje);
const E401 = error('Falta el token JWT o expiró', 'Acceso no autorizado. Se requiere un token JWT válido.');
const E403 = (mensaje = 'El rol (Jefatura) no tiene permisos para realizar esta acción.') =>
  error('El rol del usuario no tiene permiso', mensaje);
const E404 = (mensaje) => error('Recurso no encontrado', mensaje);
const E409 = (mensaje) => error('Conflicto con el estado actual de los datos', mensaje);
const E500 = (mensaje) => error('Error interno del servidor', mensaje);

const json = (schema, example, description = 'Operación exitosa') => ({
  description,
  content: { 'application/json': { schema, ...(example !== undefined ? { example } : {}) } },
});

const cuerpo = (schema, example) => ({
  required: true,
  content: { 'application/json': { schema, example } },
});

const ref = (nombre) => ({ $ref: `#/components/schemas/${nombre}` });
const lista = (nombre) => ({ type: 'array', items: ref(nombre) });
const conJWT = [{ bearerAuth: [] }];

const paramId = (descripcion) => ({
  name: 'id',
  in: 'path',
  required: true,
  description: descripcion,
  schema: { type: 'integer', minimum: 1 },
  example: 1,
});

// ---------- Ejemplos con datos ficticios ----------
const ejemploOferta = {
  cargo: 'Analista de Calidad de Procesos',
  categoria: 'Calidad',
  ubicacion: 'Puerto Montt, Los Lagos',
  modalidad: 'Híbrida',
  fechaPublicacion: '2026-12-01',
  cupos: 2,
  descripcion: 'Apoyar el control de calidad en planta de procesos.',
  funciones: 'Registrar indicadores de calidad y coordinar auditorías internas.',
  requisitos: 'Título técnico o profesional en alimentos o afines.',
  beneficios: 'Seguro complementario, bono anual y transporte.',
  sueldo: '$1.100.000 - $1.300.000 líquidos',
  publicada: true,
};

const ejemploReservaEntrada = {
  fecha: '2026-12-21',
  hora: '10:30',
  duracionMinutos: 45,
  invitarCandidato: true,
  invitarEvaluador: true,
  correosAdicionales: [],
};

const ejemploReserva = {
  id: 1,
  solicitudId: 1,
  eventoId: 'a1b2c3d4e5f6g7h8',
  fecha: '2026-12-21',
  hora: '10:30',
  duracionMinutos: 45,
  participantes: [
    { rol: 'Candidato', nombre: 'Valentina Rojas', correo: 'valentina.rojas@ejemplo.com', invitadoComo: 'proyecto.demo+valentinarojas@gmail.com' },
    { rol: 'Evaluador', nombre: 'Juan Pérez', correo: 'juan@aquachile.cl', invitadoComo: 'proyecto.demo+juan@gmail.com' },
  ],
  meetUrl: 'https://meet.google.com/abc-defg-hij',
  calendarUrl: 'https://www.google.com/calendar/event?eid=YTFiMmMz',
  estado: 'Agendada',
  reprogramaciones: 0,
  actualizadoEn: '2026-12-16 18:05',
};

const ejemploCandidato = {
  nombre: 'Valentina Rojas',
  correo: 'valentina.rojas@ejemplo.com',
  telefono: '+56 9 1234 5678',
  cargo: 'Operario de Planta',
  familiaCargo: 'Producción',
};

const ejemploSolicitud = {
  id: 3,
  candidatoId: 2,
  nombreCandidato: 'Valentina Rojas',
  correo: 'valentina.rojas@ejemplo.com',
  telefono: '+56 9 1234 5678',
  cargo: 'Analista de Calidad de Procesos',
  familiaCargo: 'Calidad',
  fechaSolicitud: '2026-12-02',
  estado: 'En proceso',
  evaluador: 'Juan Pérez',
  fechaEvaluacion: null,
  observaciones: null,
  postulacionId: 5,
  cvNombreOriginal: 'cv-valentina-rojas.pdf',
  ofertaId: 1,
  cargoOferta: 'Analista de Calidad de Procesos',
};

// ---------- Especificación ----------
export const especificacionOpenAPI = {
  openapi: '3.0.3',
  info: {
    title: 'API AquaChile — Reclutamiento y Evaluación Psicolaboral',
    version: '1.0.0',
    description: [
      'API REST del MVP de AquaChile (DSY1104 Full Stack II). Usa solo datos ficticios.',
      '',
      '**Cómo probar los endpoints protegidos:**',
      '1. Ejecuta `POST /api/auth/login` con un usuario de prueba (por ejemplo `paula@aquachile.cl` / `AquaChile2026!`).',
      '2. Copia el `token` de la respuesta.',
      '3. Presiona **Authorize** (arriba a la derecha), pega el token y confirma.',
      '',
      '**Roles:** Administrador (usuarios, roles, reinicio de datos y pruebas), Jefatura (gestión de ofertas, candidatos y solicitudes), Analista (consulta, exportación, CV e IA) y Evaluador (evaluación de solicitudes asignadas).',
      'Todos los errores responden con el formato `{ "error": "mensaje" }`.',
    ].join('\n'),
  },
  servers: [{ url: '/', description: 'Este servidor' }],
  tags: [
    { name: 'Autenticación', description: 'Login con JWT y perfil del usuario interno' },
    { name: 'Usuarios', description: 'Administración de cuentas internas, roles y estado de acceso (solo Administrador)' },
    { name: 'Ofertas públicas', description: 'Portal de oportunidades, sin iniciar sesión' },
    { name: 'Ofertas (administración)', description: 'CRUD, publicación y despublicación de ofertas' },
    { name: 'Postulaciones', description: 'Formulario público con adjunto de CV' },
    { name: 'Candidatos', description: 'Gestión interna de candidatos' },
    { name: 'Solicitudes y evaluaciones', description: 'Flujo de evaluación psicolaboral y descarga de CV' },
    { name: 'Entrevistas (Calendar y Meet)', description: 'Reserva de la entrevista psicolaboral en Google Calendar con enlace de Google Meet' },
    { name: 'Asistente de IA', description: 'Guía de entrevista orientativa con Google Gemini; requiere revisión humana' },
    { name: 'Dashboard y sistema', description: 'Indicadores, estado del servidor y datos de prueba' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Token obtenido en POST /api/auth/login. Expira según JWT_EXPIRES_IN (8 horas por defecto).',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: { error: { type: 'string' } },
        required: ['error'],
      },
      Exito: {
        type: 'object',
        properties: { success: { type: 'boolean', example: true } },
      },
      Creado: {
        type: 'object',
        properties: { success: { type: 'boolean', example: true }, id: { type: 'integer', example: 7 } },
      },
      Usuario: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          nombre: { type: 'string', example: 'Paula Reyes' },
          correo: { type: 'string', format: 'email', example: 'paula@aquachile.cl' },
          rol: { type: 'string', enum: ['Administrador', 'Analista', 'Evaluador', 'Jefatura'] },
          activo: { type: 'boolean', example: true },
          creadoEn: { type: 'string', format: 'date-time' },
        },
      },
      CredencialesLogin: {
        type: 'object',
        required: ['correo', 'password'],
        properties: {
          correo: { type: 'string', format: 'email' },
          password: { type: 'string', format: 'password' },
        },
      },
      OfertaEntrada: {
        type: 'object',
        required: [
          'cargo', 'categoria', 'ubicacion', 'modalidad', 'fechaPublicacion', 'cupos',
          'descripcion', 'funciones', 'requisitos', 'beneficios', 'sueldo',
        ],
        properties: {
          cargo: { type: 'string', maxLength: 150 },
          categoria: { type: 'string', maxLength: 100, description: 'Categoría o familia del cargo' },
          ubicacion: { type: 'string', maxLength: 150 },
          modalidad: { type: 'string', enum: ['Presencial', 'Híbrida', 'Remota'] },
          fechaPublicacion: { type: 'string', format: 'date', description: 'Formato AAAA-MM-DD' },
          cupos: { type: 'integer', minimum: 1 },
          descripcion: { type: 'string' },
          funciones: { type: 'string', description: 'Funciones principales' },
          requisitos: { type: 'string' },
          beneficios: { type: 'string' },
          sueldo: { type: 'string', maxLength: 120, description: 'Sueldo o rango salarial' },
          publicada: {
            type: 'boolean',
            default: false,
            description: 'true publica la oferta en el portal; false la despublica',
          },
        },
      },
      Oferta: {
        allOf: [
          { type: 'object', properties: { id: { type: 'integer', example: 1 } } },
          ref('OfertaEntrada'),
        ],
      },
      CandidatoEntrada: {
        type: 'object',
        required: ['nombre', 'correo', 'telefono', 'cargo', 'familiaCargo'],
        properties: {
          nombre: { type: 'string', minLength: 3 },
          correo: { type: 'string', format: 'email', description: 'Único por candidato' },
          telefono: { type: 'string', description: 'Celular chileno, por ejemplo +56 9 1234 5678' },
          cargo: { type: 'string' },
          familiaCargo: { type: 'string' },
        },
      },
      Candidato: {
        allOf: [
          { type: 'object', properties: { id: { type: 'integer', example: 2 } } },
          ref('CandidatoEntrada'),
        ],
      },
      Solicitud: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          candidatoId: { type: 'integer' },
          nombreCandidato: { type: 'string' },
          correo: { type: 'string' },
          telefono: { type: 'string' },
          cargo: { type: 'string' },
          familiaCargo: { type: 'string' },
          fechaSolicitud: { type: 'string', format: 'date' },
          estado: { type: 'string', enum: ['Pendiente', 'En proceso', 'Finalizada', 'Rechazada'] },
          evaluador: { type: 'string', description: 'Nombre del profesional responsable' },
          fechaEvaluacion: { type: 'string', format: 'date', nullable: true },
          observaciones: { type: 'string', nullable: true },
          postulacionId: { type: 'integer', nullable: true },
          cvNombreOriginal: { type: 'string', nullable: true },
          ofertaId: { type: 'integer', nullable: true },
          cargoOferta: { type: 'string', nullable: true },
        },
      },
      SolicitudEntrada: {
        type: 'object',
        required: ['candidatoId', 'cargo', 'familiaCargo', 'fechaSolicitud', 'evaluador'],
        properties: {
          candidatoId: { type: 'integer' },
          cargo: { type: 'string' },
          familiaCargo: { type: 'string' },
          fechaSolicitud: { type: 'string', format: 'date', description: 'No puede ser futura' },
          evaluador: { type: 'string', description: 'Responsable de la evaluación' },
          observaciones: { type: 'string' },
        },
      },
      EvaluacionEntrada: {
        type: 'object',
        required: ['estado', 'fechaEvaluacion'],
        properties: {
          estado: { type: 'string', enum: ['En proceso', 'Finalizada', 'Rechazada'] },
          fechaEvaluacion: {
            type: 'string',
            format: 'date',
            description: 'No puede ser anterior a la solicitud; si se cierra, tampoco futura',
          },
          observaciones: { type: 'string', description: 'Obligatorias al finalizar o rechazar' },
          evaluador: { type: 'string', description: 'Opcional: reasigna el responsable' },
        },
      },
      ReservaEntrada: {
        type: 'object',
        required: ['fecha', 'hora', 'duracionMinutos'],
        properties: {
          fecha: { type: 'string', format: 'date', description: 'Fecha futura (AAAA-MM-DD)' },
          hora: { type: 'string', pattern: '^\\d{2}:\\d{2}$', description: 'Hora de inicio en Chile (HH:MM), entre 08:00 y 20:00' },
          duracionMinutos: { type: 'integer', enum: [30, 45, 60, 90] },
          invitarCandidato: { type: 'boolean', description: 'Invita al correo del candidato' },
          invitarEvaluador: { type: 'boolean', description: 'Invita al evaluador asignado' },
          correosAdicionales: {
            type: 'array',
            maxItems: 5,
            items: { type: 'string', format: 'email' },
            description: 'Otros participantes de prueba',
          },
        },
      },
      Participante: {
        type: 'object',
        properties: {
          rol: { type: 'string', enum: ['Candidato', 'Evaluador', 'Invitado'] },
          nombre: { type: 'string', nullable: true },
          correo: { type: 'string', description: 'Correo registrado en el sistema' },
          invitadoComo: {
            type: 'string',
            nullable: true,
            description: 'Correo al que Google envió la invitación. Las cuentas ficticias (@aquachile.cl, @ejemplo.cl) se redirigen a un alias de CORREO_PROYECTO.',
          },
        },
      },
      Reserva: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          solicitudId: { type: 'integer' },
          eventoId: { type: 'string', description: 'Identificador del evento en Google Calendar' },
          fecha: { type: 'string', format: 'date' },
          hora: { type: 'string', example: '10:30' },
          duracionMinutos: { type: 'integer' },
          participantes: { type: 'array', items: ref('Participante') },
          meetUrl: { type: 'string', nullable: true, description: 'Enlace de Google Meet' },
          calendarUrl: { type: 'string', nullable: true, description: 'Enlace al evento en Google Calendar' },
          estado: { type: 'string', enum: ['Agendada', 'Reprogramada'] },
          reprogramaciones: { type: 'integer' },
          actualizadoEn: { type: 'string', example: '2026-12-16 18:05' },
        },
      },
      Estadisticas: {
        type: 'object',
        properties: {
          candidatos: { type: 'integer' },
          pendientes: { type: 'integer' },
          enProceso: { type: 'integer' },
          finalizadas: { type: 'integer' },
          rechazadas: { type: 'integer' },
          total: { type: 'integer' },
        },
      },
    },
  },
  paths: {
    // ===== Sistema =====
    '/api/health': {
      get: {
        tags: ['Dashboard y sistema'],
        summary: 'Comprobar que el servidor está activo',
        responses: {
          200: json(
            { type: 'object', properties: { status: { type: 'string' }, server: { type: 'string' }, time: { type: 'string', format: 'date-time' } } },
            { status: 'ok', server: 'AquaChile Backend Express', time: '2026-12-03T15:00:00.000Z' }
          ),
        },
      },
    },

    // ===== Autenticación =====
    '/api/auth/login': {
      post: {
        tags: ['Autenticación'],
        summary: 'Iniciar sesión y obtener un JWT',
        description: 'Valida correo y contraseña (bcrypt) y entrega un token firmado; el rol y estado actuales se consultan desde la base de datos en cada solicitud protegida.',
        requestBody: cuerpo(ref('CredencialesLogin'), { correo: 'paula@aquachile.cl', password: 'AquaChile2026!' }),
        responses: {
          200: json(
            { type: 'object', properties: { token: { type: 'string' }, usuario: ref('Usuario') } },
            {
              token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
              usuario: { id: 1, nombre: 'Paula Reyes', correo: 'paula@aquachile.cl', rol: 'Administrador' },
            }
          ),
          400: E400('Debes ingresar correo y contraseña.'),
          401: error('Correo o contraseña incorrectos', 'Credenciales inválidas.'),
          403: error('Cuenta desactivada', 'Esta cuenta se encuentra desactivada.'),
          500: E500('Error al iniciar sesión.'),
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Autenticación'],
        summary: 'Consultar el usuario del token actual',
        security: conJWT,
        responses: {
          200: json({ type: 'object', properties: { usuario: ref('Usuario') } }, {
            usuario: { id: 1, nombre: 'Paula Reyes', correo: 'paula@aquachile.cl', rol: 'Administrador' },
          }),
          401: E401,
        },
      },
    },
    '/api/auth/usuarios-demo': {
      get: {
        tags: ['Autenticación'],
        summary: 'Listar cuentas demo activas con su rol actual para el login',
        responses: {
          200: json(lista('Usuario'), [{ id: 1, nombre: 'Paula Reyes', correo: 'paula@aquachile.cl', rol: 'Administrador' }]),
          500: E500('Error al consultar los usuarios de prueba.'),
        },
      },
    },

    // ===== Usuarios =====
    '/api/usuarios': {
      get: {
        tags: ['Usuarios'],
        summary: 'Listar usuarios internos',
        description: 'Solo Administrador. No incluye contraseñas ni hashes.',
        security: conJWT,
        responses: {
          200: json(
            lista('Usuario'),
            [{ id: 1, nombre: 'Paula Reyes', correo: 'paula@aquachile.cl', rol: 'Administrador', activo: true, creadoEn: '2026-10-01T10:00:00.000Z' }]
          ),
          401: E401,
          403: E403(),
          500: E500('Error al consultar los usuarios.'),
        },
      },
      post: {
        tags: ['Usuarios'],
        summary: 'Crear una cuenta de usuario',
        description: 'Solo Administrador. La contraseña se almacena como hash y la cuenta inicia activa.',
        security: conJWT,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nombre', 'correo', 'password', 'rol'],
                properties: {
                  nombre: { type: 'string', maxLength: 150 },
                  correo: { type: 'string', format: 'email', maxLength: 150 },
                  password: { type: 'string', minLength: 8 },
                  rol: { type: 'string', enum: ['Administrador', 'Analista', 'Evaluador', 'Jefatura'] },
                },
              },
              example: { nombre: 'Marta Díaz', correo: 'marta@aquachile.cl', password: 'ClaveSegura2026!', rol: 'Jefatura' },
            },
          },
        },
        responses: {
          201: json(ref('Creado'), { success: true, id: 7 }, 'Usuario creado'),
          400: E400('Nombre, correo, contraseña y rol son obligatorios.'),
          401: E401,
          403: E403(),
          409: E409('Ya existe un usuario registrado con ese correo.'),
          500: E500('Error al crear el usuario.'),
        },
      },
    },
    '/api/usuarios/{id}': {
      patch: {
        tags: ['Usuarios'],
        summary: 'Cambiar el rol o estado de un usuario',
        description: 'Solo Administrador. No permite cambiar la propia cuenta ni dejar el sistema sin un Administrador activo.',
        security: conJWT,
        parameters: [paramId('ID del usuario')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                additionalProperties: false,
                properties: {
                  rol: { type: 'string', enum: ['Administrador', 'Analista', 'Evaluador', 'Jefatura'] },
                  activo: { type: 'boolean' },
                },
              },
              example: { rol: 'Analista', activo: true },
            },
          },
        },
        responses: {
          200: json(ref('Exito'), { success: true }),
          400: E400('Solo se pueden actualizar el rol o el estado activo del usuario.'),
          401: E401,
          403: E403(),
          404: E404('Usuario no encontrado.'),
          409: E409('Debe mantenerse al menos un Administrador activo.'),
          500: E500('Error al actualizar el usuario.'),
        },
      },
      delete: {
        tags: ['Usuarios'],
        summary: 'Eliminar una cuenta de usuario',
        description: 'Solo Administrador. No permite eliminar la propia cuenta ni dejar el sistema sin un Administrador activo.',
        security: conJWT,
        parameters: [paramId('ID del usuario')],
        responses: {
          200: json(ref('Exito'), { success: true }),
          400: E400('No puedes eliminar tu propia cuenta.'),
          401: E401,
          403: E403(),
          404: E404('Usuario no encontrado.'),
          409: E409('Debe mantenerse al menos un Administrador activo.'),
          500: E500('Error al eliminar el usuario.'),
        },
      },
    },

    // ===== Ofertas públicas =====
    '/api/ofertas/publicadas': {
      get: {
        tags: ['Ofertas públicas'],
        summary: 'Listar ofertas publicadas, con búsqueda y filtro',
        parameters: [
          { name: 'q', in: 'query', description: 'Busca en cargo, categoría y ubicación', schema: { type: 'string' }, example: 'calidad' },
          { name: 'categoria', in: 'query', description: 'Filtra por categoría exacta', schema: { type: 'string' }, example: 'Calidad' },
        ],
        responses: {
          200: json(lista('Oferta'), [{ id: 1, ...ejemploOferta }]),
          500: E500('Error al consultar las ofertas publicadas.'),
        },
      },
    },
    '/api/ofertas/publicadas/{id}': {
      get: {
        tags: ['Ofertas públicas'],
        summary: 'Ver el detalle de una oferta publicada',
        parameters: [paramId('ID de la oferta')],
        responses: {
          200: json(ref('Oferta'), { id: 1, ...ejemploOferta }),
          400: E400('El identificador de oferta no es válido.'),
          404: E404('Oferta no encontrada.'),
          500: E500('Error al consultar la oferta.'),
        },
      },
    },

    // ===== Ofertas (administración) =====
    '/api/ofertas': {
      get: {
        tags: ['Ofertas (administración)'],
        summary: 'Listar todas las ofertas, publicadas o no',
        description: 'Roles: Jefatura y Analista (consulta).',
        security: conJWT,
        responses: {
          200: json(lista('Oferta'), [{ id: 1, ...ejemploOferta }, { id: 2, ...ejemploOferta, cargo: 'Operario de Planta', publicada: false }]),
          401: E401,
          403: E403(),
          500: E500('Error al consultar las ofertas.'),
        },
      },
      post: {
        tags: ['Ofertas (administración)'],
        summary: 'Crear una oferta',
        description: 'Solo Jefatura. Con `publicada: true` aparece de inmediato en el portal público.',
        security: conJWT,
        requestBody: cuerpo(ref('OfertaEntrada'), ejemploOferta),
        responses: {
          201: json(ref('Creado'), { success: true, id: 7 }, 'Oferta creada'),
          400: E400('El campo "requisitos" es obligatorio.'),
          401: E401,
          403: E403('El rol (Evaluador) no tiene permisos para realizar esta acción.'),
          500: E500('Error al crear la oferta.'),
        },
      },
    },
    '/api/ofertas/{id}': {
      get: {
        tags: ['Ofertas (administración)'],
        summary: 'Consultar una oferta',
        description: 'Roles: Jefatura y Analista (consulta).',
        security: conJWT,
        parameters: [paramId('ID de la oferta')],
        responses: {
          200: json(ref('Oferta'), { id: 1, ...ejemploOferta }),
          400: E400('El identificador de oferta no es válido.'),
          401: E401,
          403: E403(),
          404: E404('Oferta no encontrada.'),
          500: E500('Error al consultar la oferta.'),
        },
      },
      put: {
        tags: ['Ofertas (administración)'],
        summary: 'Editar, publicar o despublicar una oferta',
        description: 'Solo Jefatura. Reemplaza todos los campos; para despublicar envía la oferta con `publicada: false`.',
        security: conJWT,
        parameters: [paramId('ID de la oferta')],
        requestBody: cuerpo(ref('OfertaEntrada'), { ...ejemploOferta, publicada: false }),
        responses: {
          200: json(ref('Exito'), { success: true }),
          400: E400('La modalidad debe ser una de estas opciones: Presencial, Híbrida, Remota.'),
          401: E401,
          403: E403(),
          404: E404('Oferta no encontrada.'),
          500: E500('Error al actualizar la oferta.'),
        },
      },
      delete: {
        tags: ['Ofertas (administración)'],
        summary: 'Eliminar una oferta sin postulaciones',
        description: 'Solo Jefatura. Si la oferta ya tiene postulaciones, se rechaza para conservar el historial.',
        security: conJWT,
        parameters: [paramId('ID de la oferta')],
        responses: {
          200: json(ref('Exito'), { success: true }),
          400: E400('El identificador de oferta no es válido.'),
          401: E401,
          403: E403(),
          404: E404('Oferta no encontrada.'),
          409: E409('La oferta tiene postulaciones asociadas. Despublícala para conservar su historial.'),
          500: E500('Error al eliminar la oferta.'),
        },
      },
    },

    // ===== Postulaciones =====
    '/api/postulaciones': {
      post: {
        tags: ['Postulaciones'],
        summary: 'Postular a una oferta adjuntando el CV (público)',
        description: [
          'No requiere sesión. En una sola transacción registra o actualiza el candidato, crea su solicitud en estado **Pendiente**',
          'y la postulación vinculada a la oferta. El CV se guarda en Google Drive (o en disco local si Drive no está configurado),',
          'en una carpeta propia con el nombre del postulante y un identificador único.',
          'La solicitud se asigna automáticamente al Evaluador activo con menos solicitudes asignadas; los empates se resuelven por ID de usuario.',
          '',
          'Validaciones del CV: PDF, DOC o DOCX; máximo 5 MB; la extensión y el contenido real del archivo deben coincidir.',
        ].join('\n'),
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['nombre', 'correo', 'telefono', 'ofertaId', 'cv'],
                properties: {
                  nombre: { type: 'string', minLength: 3, example: 'Valentina Rojas' },
                  correo: { type: 'string', format: 'email', example: 'valentina.rojas@ejemplo.com' },
                  telefono: { type: 'string', example: '+56 9 1234 5678' },
                  ofertaId: { type: 'integer', example: 1 },
                  cv: { type: 'string', format: 'binary', description: 'CV ficticio en PDF, DOC o DOCX (máx. 5 MB)' },
                },
              },
            },
          },
        },
        responses: {
          201: json(
            {
              type: 'object',
              properties: {
                success: { type: 'boolean' },
                mensaje: { type: 'string' },
                candidatoId: { type: 'integer' },
                solicitudId: { type: 'integer' },
                postulacionId: { type: 'integer' },
                notificacion: {
                  type: 'object',
                  properties: {
                    enviada: { type: 'boolean', description: 'Indica si se envió el registro interno por correo.' },
                  },
                },
              },
            },
            {
              success: true,
              mensaje: '¡Postulación enviada con éxito!',
              candidatoId: 2,
              solicitudId: 3,
              postulacionId: 5,
              notificacion: { enviada: true },
            },
            'Postulación registrada'
          ),
          400: E400('El CV debe ser un archivo PDF, DOC o DOCX.'),
          404: E404('La oferta no existe o ya no está publicada.'),
          409: E409('Ya existe una postulación tuya para esta oferta.'),
          503: error('No hay Evaluadores disponibles', 'No hay Evaluadores activos disponibles para recibir esta solicitud.'),
          500: E500('Ocurrió un error en el servidor al registrar la postulación.'),
        },
      },
    },

    // ===== Candidatos =====
    '/api/candidatos': {
      get: {
        tags: ['Candidatos'],
        summary: 'Listar candidatos',
        description: 'Roles: Jefatura, Analista y Evaluador.',
        security: conJWT,
        responses: {
          200: json(lista('Candidato'), [{ id: 2, ...ejemploCandidato }]),
          401: E401,
          500: E500('Error al consultar candidatos en la base de datos.'),
        },
      },
      post: {
        tags: ['Candidatos'],
        summary: 'Registrar un candidato',
        description: 'Solo Jefatura.',
        security: conJWT,
        requestBody: cuerpo(ref('CandidatoEntrada'), ejemploCandidato),
        responses: {
          201: json(ref('Creado'), { success: true, id: 8 }, 'Candidato creado'),
          400: E400('El teléfono debe ser un celular chileno.'),
          401: E401,
          403: E403(),
          409: E409('Ya existe un candidato registrado con este correo electrónico.'),
          500: E500('Error al registrar el candidato.'),
        },
      },
    },
    '/api/candidatos/{id}': {
      put: {
        tags: ['Candidatos'],
        summary: 'Editar un candidato',
        description: 'Solo Jefatura.',
        security: conJWT,
        parameters: [paramId('ID del candidato')],
        requestBody: cuerpo(ref('CandidatoEntrada'), { ...ejemploCandidato, telefono: '+56 9 8765 4321' }),
        responses: {
          200: json(ref('Exito'), { success: true }),
          400: E400('El correo electrónico no es válido.'),
          401: E401,
          403: E403(),
          404: E404('Candidato no encontrado.'),
          409: E409('Ya existe un candidato registrado con este correo electrónico.'),
          500: E500('Error al actualizar el candidato.'),
        },
      },
    },

    // ===== Solicitudes y evaluaciones =====
    '/api/solicitudes': {
      get: {
        tags: ['Solicitudes y evaluaciones'],
        summary: 'Listar solicitudes de evaluación',
        description: 'Cualquier usuario interno con sesión. Un Evaluador solo recibe las solicitudes asignadas a él.',
        security: conJWT,
        parameters: [
          {
            name: 'estado',
            in: 'query',
            description: 'Filtra por estado',
            schema: { type: 'string', enum: ['Pendiente', 'En proceso', 'Finalizada', 'Rechazada'] },
          },
        ],
        responses: {
          200: json(lista('Solicitud'), [ejemploSolicitud]),
          401: E401,
          500: E500('Error al consultar las solicitudes.'),
        },
      },
      post: {
        tags: ['Solicitudes y evaluaciones'],
        summary: 'Crear una solicitud de evaluación',
        description: 'Solo Jefatura. La solicitud nace en estado Pendiente.',
        security: conJWT,
        requestBody: cuerpo(ref('SolicitudEntrada'), {
          candidatoId: 2,
          cargo: 'Operario de Planta',
          familiaCargo: 'Producción',
          fechaSolicitud: '2026-12-02',
          evaluador: 'Juan Pérez',
          observaciones: 'Prioridad alta por temporada.',
        }),
        responses: {
          201: json(ref('Creado'), { success: true, id: 9 }, 'Solicitud creada'),
          400: E400('La fecha de solicitud no puede ser futura.'),
          401: E401,
          403: E403(),
          500: E500('Error al crear la solicitud.'),
        },
      },
    },
    '/api/solicitudes/{id}': {
      get: {
        tags: ['Solicitudes y evaluaciones'],
        summary: 'Ver el detalle de una solicitud',
        description: 'Roles: Jefatura, Analista y Evaluador. Incluye la oferta y el nombre del CV si nació de una postulación; el Evaluador solo ve las suyas.',
        security: conJWT,
        parameters: [paramId('ID de la solicitud')],
        responses: {
          200: json(ref('Solicitud'), ejemploSolicitud),
          401: E401,
          403: E403('Solo puedes consultar solicitudes asignadas a ti.'),
          404: E404('Solicitud no encontrada.'),
          500: E500('Error al consultar la solicitud.'),
        },
      },
    },
    '/api/solicitudes/{id}/cv': {
      get: {
        tags: ['Solicitudes y evaluaciones'],
        summary: 'Descargar el CV de la postulación',
        description: 'Jefatura y Analista pueden descargar cualquier CV; un Evaluador solo el de sus solicitudes asignadas.',
        security: conJWT,
        parameters: [paramId('ID de la solicitud')],
        responses: {
          200: {
            description: 'Archivo del CV',
            content: {
              'application/pdf': { schema: { type: 'string', format: 'binary' } },
              'application/msword': { schema: { type: 'string', format: 'binary' } },
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
                schema: { type: 'string', format: 'binary' },
              },
            },
          },
          401: E401,
          403: E403('Solo el evaluador asignado puede descargar este CV.'),
          404: E404('No hay un CV asociado a esta solicitud.'),
          500: E500('Error al preparar la descarga del CV.'),
          502: error('Google Drive no entregó el archivo', 'No se pudo obtener el CV desde el almacenamiento.'),
        },
      },
    },
    '/api/solicitudes/{id}/iniciar': {
      patch: {
        tags: ['Solicitudes y evaluaciones'],
        summary: 'Iniciar la evaluación (Pendiente → En proceso)',
        description: 'Solo el Evaluador asignado. Solo funciona si la solicitud está Pendiente.',
        security: conJWT,
        parameters: [paramId('ID de la solicitud')],
        responses: {
          200: json(
            { type: 'object', properties: { success: { type: 'boolean' }, mensaje: { type: 'string' } } },
            { success: true, mensaje: 'Evaluación iniciada exitosamente.' }
          ),
          401: E401,
          403: E403('Solo el evaluador asignado puede iniciar esta evaluación.'),
          404: E404('Solicitud no encontrada.'),
          409: E409('La solicitud ya está en estado "Finalizada".'),
          500: E500('Error al actualizar el estado de la solicitud.'),
        },
      },
    },
    '/api/solicitudes/{id}/evaluar': {
      patch: {
        tags: ['Solicitudes y evaluaciones'],
        summary: 'Registrar la evaluación y cambiar el estado',
        description: 'Solo el Evaluador asignado.',
        security: conJWT,
        parameters: [paramId('ID de la solicitud')],
        requestBody: cuerpo(ref('EvaluacionEntrada'), {
          estado: 'Finalizada',
          fechaEvaluacion: '2026-12-03',
          observaciones: 'Perfil adecuado al cargo. Buena comunicación y trabajo en equipo.',
        }),
        responses: {
          200: json(
            { type: 'object', properties: { success: { type: 'boolean' }, mensaje: { type: 'string' } } },
            { success: true, mensaje: 'Evaluación guardada como Finalizada.' }
          ),
          400: E400('Las observaciones son obligatorias al finalizar o rechazar.'),
          401: E401,
          403: E403('Solo el evaluador asignado puede evaluar esta solicitud.'),
          404: E404('Solicitud no encontrada.'),
          500: E500('Error al registrar la evaluación en la base de datos.'),
        },
      },
    },

    // ===== Entrevistas en Google Calendar y Meet =====
    '/api/solicitudes/{id}/reserva': {
      get: {
        tags: ['Entrevistas (Calendar y Meet)'],
        summary: 'Consultar la entrevista agendada de una solicitud',
        description: 'Roles: Jefatura, Analista y el Evaluador asignado. Retorna `{ "reserva": null }` si aún no hay entrevista.',
        security: conJWT,
        parameters: [paramId('ID de la solicitud')],
        responses: {
          200: json(
            { type: 'object', properties: { reserva: { ...ref('Reserva'), nullable: true } } },
            { reserva: ejemploReserva }
          ),
          401: E401,
          403: E403('Solo puedes consultar solicitudes asignadas a ti.'),
          404: E404('Solicitud no encontrada.'),
          500: E500('Error al consultar la entrevista agendada.'),
        },
      },
      post: {
        tags: ['Entrevistas (Calendar y Meet)'],
        summary: 'Agendar la entrevista en Google Calendar con enlace de Meet',
        description: [
          'Roles: Analista y el Evaluador asignado (Jefatura solo consulta).',
          'Crea el evento con enlace de Google Meet, envía las invitaciones y guarda la reserva en MySQL.',
          'Si MySQL falla después de crear el evento, el evento se elimina para no dejarlo huérfano.',
        ].join(' '),
        security: conJWT,
        parameters: [paramId('ID de la solicitud')],
        requestBody: cuerpo(ref('ReservaEntrada'), ejemploReservaEntrada),
        responses: {
          201: json(
            { type: 'object', properties: { mensaje: { type: 'string' }, reserva: ref('Reserva') } },
            { mensaje: 'Entrevista agendada en Google Calendar. Las invitaciones fueron enviadas.', reserva: ejemploReserva },
            'Entrevista agendada'
          ),
          400: E400('La entrevista debe agendarse en una fecha y hora futura.'),
          401: E401,
          403: E403('Solo el evaluador asignado puede agendar la entrevista de esta solicitud.'),
          404: E404('Solicitud no encontrada.'),
          409: E409('Esta solicitud ya tiene una entrevista agendada. Usa la opción de reprogramar.'),
          500: E500('Error al guardar la entrevista agendada.'),
          502: error('Google Calendar rechazó la operación', 'Google Calendar no respondió correctamente: Google Calendar no pudo crear el evento (401): Invalid Credentials'),
          503: error('Google Calendar no está configurado', 'Google Calendar no está configurado en el servidor. Revisa las variables GOOGLE_CALENDAR_* del .env.'),
        },
      },
      patch: {
        tags: ['Entrevistas (Calendar y Meet)'],
        summary: 'Reprogramar la entrevista',
        description: [
          'Roles: Analista y el Evaluador asignado.',
          'Mueve el mismo evento de Google Calendar (el enlace de Meet se mantiene), avisa a los participantes',
          'y actualiza la reserva con estado Reprogramada. Si MySQL falla, el evento vuelve a su horario anterior.',
        ].join(' '),
        security: conJWT,
        parameters: [paramId('ID de la solicitud')],
        requestBody: cuerpo(ref('ReservaEntrada'), { ...ejemploReservaEntrada, fecha: '2026-12-22', hora: '15:00' }),
        responses: {
          200: json(
            { type: 'object', properties: { mensaje: { type: 'string' }, reserva: ref('Reserva') } },
            {
              mensaje: 'Entrevista reprogramada. Google Calendar avisó del cambio a los participantes.',
              reserva: { ...ejemploReserva, fecha: '2026-12-22', hora: '15:00', estado: 'Reprogramada', reprogramaciones: 1 },
            }
          ),
          400: E400('La entrevista debe quedar entre las 08:00 y las 20:00.'),
          401: E401,
          403: E403('Solo el evaluador asignado puede agendar la entrevista de esta solicitud.'),
          404: E404('Esta solicitud no tiene una entrevista agendada para reprogramar.'),
          409: E409('La solicitud está finalizada: ya no se pueden agendar entrevistas.'),
          500: E500('Error al reprogramar la entrevista.'),
          502: error('Google Calendar rechazó la operación', 'Google Calendar no respondió correctamente: Google Calendar no pudo reprogramar el evento (404): Not Found'),
          503: error('Google Calendar no está configurado', 'Google Calendar no está configurado en el servidor. Revisa las variables GOOGLE_CALENDAR_* del .env.'),
        },
      },
    },

    // ===== Asistente de IA =====
    '/api/solicitudes/{id}/ia/entrevista': {
      post: {
        tags: ['Asistente de IA'],
        summary: 'Generar una guía de entrevista orientativa con Google Gemini',
        description: [
          'Roles: Jefatura, Analista y el Evaluador asignado.',
          '',
          'A Gemini **solo se envían datos del cargo** (cargo, familia, descripción, funciones y requisitos de la oferta) y,',
          'si el analista lo decide, notas anonimizadas: antes de enviarlas se eliminan correos, teléfonos y RUT.',
          'Nunca se envían el nombre, el contacto, el CV ni las observaciones de la evaluación.',
          '',
          'La respuesta no incluye puntajes ni recomendaciones de contratar o descartar, y no modifica la solicitud:',
          'la revisión humana es obligatoria. El bloque `transparencia` muestra qué se envió, qué se excluyó y las instrucciones del modelo.',
        ].join('\n'),
        security: conJWT,
        parameters: [paramId('ID de la solicitud')],
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  antecedentes: {
                    type: 'string',
                    maxLength: 1500,
                    description: 'Opcional. Notas del analista sin datos personales (se filtran correos, teléfonos y RUT).',
                  },
                },
              },
              example: { antecedentes: 'Experiencia de 3 años en control de calidad en planta de alimentos.' },
            },
          },
        },
        responses: {
          200: json(
            {
              type: 'object',
              properties: {
                resumenCargo: { type: 'string' },
                criterios: { type: 'array', items: { type: 'object', properties: { nombre: { type: 'string' }, motivo: { type: 'string' } } } },
                preguntas: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: { pregunta: { type: 'string' }, criterio: { type: 'string' }, queObservar: { type: 'string' } },
                  },
                },
                alertas: { type: 'array', items: { type: 'string' } },
                advertencia: { type: 'string' },
                transparencia: {
                  type: 'object',
                  properties: {
                    modelo: { type: 'string' },
                    generadoEn: { type: 'string', format: 'date-time' },
                    datosEnviados: { type: 'object' },
                    datosEliminados: { type: 'array', items: { type: 'string' } },
                    datosExcluidos: { type: 'array', items: { type: 'string' } },
                    instrucciones: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
            {
              resumenCargo: 'Cargo orientado al control de calidad en planta, con registro de indicadores y auditorías internas.',
              criterios: [{ nombre: 'Rigurosidad en registros', motivo: 'La oferta pide registrar indicadores de calidad.' }],
              preguntas: [
                {
                  pregunta: 'Cuéntame de una vez en que detectaste un error en un registro de control. ¿Qué hiciste?',
                  criterio: 'Rigurosidad en registros',
                  queObservar: 'Pasos concretos, verificación y comunicación con el equipo.',
                },
              ],
              alertas: ['La oferta no detalla el turno ni el equipo a cargo.'],
              advertencia: 'Sugerencias orientativas generadas por IA. No evalúan al postulante ni deciden su contratación o descarte.',
              transparencia: {
                modelo: 'gemini-3.5-flash',
                generadoEn: '2026-12-03T15:00:00.000Z',
                datosEnviados: { cargo: 'Analista de Calidad de Procesos', familiaCargo: 'Calidad', requisitos: 'Título técnico...' },
                datosEliminados: [],
                datosExcluidos: ['Nombre del postulante', 'Correo y teléfono', 'Archivo CV'],
                instrucciones: ['No decides contrataciones ni descartes...'],
              },
            }
          ),
          400: E400('Los antecedentes no pueden superar 1500 caracteres.'),
          401: E401,
          403: E403('Solo el evaluador asignado puede usar el asistente en esta solicitud.'),
          404: E404('Solicitud no encontrada.'),
          429: error('Límite de uso de la IA alcanzado', 'Se alcanzó el límite de uso gratuito de la IA. Espera un minuto e intenta otra vez.'),
          500: E500('Error al generar la guía de entrevista.'),
          502: error('El servicio de IA falló', 'El servicio de IA no pudo generar la respuesta.'),
          503: error('IA no configurada', 'El asistente de IA no está configurado: falta GEMINI_API_KEY en el .env del backend.'),
        },
      },
    },

    // ===== Dashboard =====
    '/api/estadisticas': {
      get: {
        tags: ['Dashboard y sistema'],
        summary: 'Indicadores del dashboard',
        description: 'Roles: Jefatura, Analista y Evaluador. Administrador no consulta métricas de negocio.',
        security: conJWT,
        responses: {
          200: json(ref('Estadisticas'), { candidatos: 6, pendientes: 2, enProceso: 1, finalizadas: 2, rechazadas: 1, total: 6 }),
          401: E401,
          403: E403(),
          500: E500('Error al calcular estadísticas.'),
        },
      },
    },
    '/api/reset': {
      post: {
        tags: ['Dashboard y sistema'],
        summary: 'Restaurar los datos de prueba',
        description: 'Solo Administrador. Restaura los usuarios, candidatos y ofertas iniciales, eliminando los registros y cuentas agregados posteriormente.',
        security: conJWT,
        responses: {
          200: json(
            { type: 'object', properties: { success: { type: 'boolean' }, mensaje: { type: 'string' } } },
            { success: true, mensaje: 'Base de datos restaurada con datos iniciales.' }
          ),
          401: E401,
          403: E403('El rol (Analista) no tiene permisos para realizar esta acción.'),
          500: E500('Error al resetear datos de prueba.'),
        },
      },
    },
  },
};
