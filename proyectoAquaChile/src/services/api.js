import { cerrarSesion, getToken } from '../data/catalogos';

// Única puerta de entrada a los datos: todas las páginas hablan con el backend desde aquí
const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

const pedir = async (ruta, { metodo = 'GET', datos } = {}) => {
  const token = getToken();
  const headers = {};
  const esFormData = typeof FormData !== 'undefined' && datos instanceof FormData;
  if (datos && !esFormData) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let respuesta;
  try {
    respuesta = await fetch(`${API_BASE_URL}${ruta}`, {
      method: metodo,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: datos ? (esFormData ? datos : JSON.stringify(datos)) : undefined,
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Revisa que el backend y MySQL estén encendidos.');
  }

  const cuerpo = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    if (respuesta.status === 401 && ruta !== '/auth/login') {
      cerrarSesion();
    }
    throw new Error(cuerpo?.error ?? 'El servidor no pudo completar la operación.');
  }
  return cuerpo;
};

export const iniciarSesionApi = (correo, password) =>
  pedir('/auth/login', { metodo: 'POST', datos: { correo, password } });
export const obtenerUsuariosDemo = () => pedir('/auth/usuarios-demo');
export const obtenerPerfil = () => pedir('/auth/me');

export const obtenerUsuarios = () => pedir('/usuarios');
export const crearUsuario = (datos) => pedir('/usuarios', { metodo: 'POST', datos });
export const actualizarUsuario = (id, datos) => pedir(`/usuarios/${id}`, { metodo: 'PATCH', datos });
export const eliminarUsuario = (id) => pedir(`/usuarios/${id}`, { metodo: 'DELETE' });

export const enviarPostulacion = (datos) => pedir('/postulaciones', { metodo: 'POST', datos });

export const obtenerOfertasPublicadas = (filtros = {}) => {
  const parametros = new URLSearchParams();
  if (filtros.q) parametros.set('q', filtros.q);
  if (filtros.categoria) parametros.set('categoria', filtros.categoria);
  const query = parametros.toString();
  return pedir(`/ofertas/publicadas${query ? `?${query}` : ''}`);
};
export const obtenerOfertaPublicada = (id) => pedir(`/ofertas/publicadas/${id}`);
export const obtenerOfertas = () => pedir('/ofertas');
export const obtenerOferta = (id) => pedir(`/ofertas/${id}`);
export const crearOferta = (datos) => pedir('/ofertas', { metodo: 'POST', datos });
export const actualizarOferta = (id, datos) => pedir(`/ofertas/${id}`, { metodo: 'PUT', datos });
export const eliminarOferta = (id) => pedir(`/ofertas/${id}`, { metodo: 'DELETE' });

export const obtenerCandidatos = () => pedir('/candidatos');
export const crearCandidato = (datos) => pedir('/candidatos', { metodo: 'POST', datos });
export const actualizarCandidato = (id, datos) => pedir(`/candidatos/${id}`, { metodo: 'PUT', datos });

export const obtenerSolicitudes = () => pedir('/solicitudes');
export const obtenerSolicitud = (id) => pedir(`/solicitudes/${id}`);
export const crearSolicitud = (datos) => pedir('/solicitudes', { metodo: 'POST', datos });
export const iniciarEvaluacion = (id) => pedir(`/solicitudes/${id}/iniciar`, { metodo: 'PATCH' });
export const evaluarSolicitud = (id, datos) => pedir(`/solicitudes/${id}/evaluar`, { metodo: 'PATCH', datos });
// Asistente de IA (Gemini en el backend): guía de entrevista orientativa
export const sugerirGuiaEntrevista = (id, antecedentes) =>
  pedir(`/solicitudes/${id}/ia/entrevista`, { metodo: 'POST', datos: { antecedentes } });

// Entrevista en Google Calendar con enlace de Meet: el backend habla con Google, el navegador nunca ve credenciales
export const obtenerReserva = (id) => pedir(`/solicitudes/${id}/reserva`);
export const agendarEntrevista = (id, datos) => pedir(`/solicitudes/${id}/reserva`, { metodo: 'POST', datos });
export const reprogramarEntrevista = (id, datos) => pedir(`/solicitudes/${id}/reserva`, { metodo: 'PATCH', datos });

export const obtenerEstadisticas = () => pedir('/estadisticas');
export const resetearDatosBD = () => pedir('/reset', { metodo: 'POST' });

export const descargarCV = async (id) => {
  const token = getToken();
  let respuesta;
  try {
    respuesta = await fetch(`${API_BASE_URL}/solicitudes/${id}/cv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Revisa que el backend y MySQL estén encendidos.');
  }

  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => null);
    if (respuesta.status === 401) cerrarSesion();
    throw new Error(cuerpo?.error ?? 'No se pudo descargar el CV.');
  }
  return respuesta.blob();
};
