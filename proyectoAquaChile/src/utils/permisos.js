// Qué puede hacer cada rol, según la tabla de roles del caso
const PERMISOS = {
  Administrador: ["administrarUsuarios", "reiniciarDatos"],
  Analista: ["exportarDatos"],
  Evaluador: ["evaluar"],
  Jefatura: ["gestionarRegistros"],
};

export const puede = (usuario, permiso) => Boolean(PERMISOS[usuario?.rol]?.includes(permiso));

// El evaluador solo consulta las solicitudes que tiene asignadas
export const solicitudesVisibles = (usuario, solicitudes) =>
  usuario?.rol === "Evaluador"
    ? solicitudes.filter((s) => s.evaluador === usuario.nombre)
    : solicitudes;

export const puedeEvaluar = (usuario, solicitud) =>
  puede(usuario, "evaluar") && solicitudesVisibles(usuario, [solicitud]).length > 0;

export const puedeDescargarCV = (usuario, solicitud) =>
  ["Jefatura", "Analista"].includes(usuario?.rol) ||
  (usuario?.rol === "Evaluador" && puedeEvaluar(usuario, solicitud));

// El asistente de IA lo usan quienes preparan o hacen la entrevista: mismas reglas que el CV
export const puedeUsarAsistenteIA = puedeDescargarCV;

// La entrevista agendada la ven quienes pueden ver el CV; la agendan el Analista y el Evaluador asignado.
// Jefatura solo consulta.
export const puedeVerEntrevista = puedeDescargarCV;
export const puedeAgendarEntrevista = (usuario, solicitud) =>
  usuario?.rol === "Analista" || (usuario?.rol === "Evaluador" && puedeEvaluar(usuario, solicitud));
