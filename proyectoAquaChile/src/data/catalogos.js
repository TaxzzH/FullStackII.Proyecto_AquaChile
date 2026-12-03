// Listas fijas del sistema. Los candidatos y las solicitudes viven en la base de datos.
export const familiasCargo = ["Operaciones", "Calidad", "Mantenimiento", "Administración"];

export const estadosSolicitud = ["Pendiente", "En proceso", "Finalizada", "Rechazada"];

// Usuarios ficticios de prueba (contraseña demo: AquaChile2026!)
export const usuarios = [
  { id: 1, nombre: "Paula Reyes", correo: "paula@aquachile.cl", rol: "Administrador" },
  { id: 2, nombre: "Sofía Lagos", correo: "sofia@aquachile.cl", rol: "Analista" },
  { id: 3, nombre: "Juan Pérez", correo: "juan@aquachile.cl", rol: "Evaluador" },
  { id: 4, nombre: "Camila Fuentes", correo: "camila@aquachile.cl", rol: "Evaluador" },
  { id: 5, nombre: "Rodrigo Vera", correo: "rodrigo@aquachile.cl", rol: "Evaluador" },
  { id: 6, nombre: "Marta Díaz", correo: "marta@aquachile.cl", rol: "Jefatura" }
];

export const responsables = usuarios.filter((u) => u.rol === "Evaluador").map((u) => u.nombre);

// La sesión y el JWT viven en sessionStorage hasta cerrar la pestaña
export const getToken = () => sessionStorage.getItem("token_aqua");

export const getSesion = () => {
  const usuario = JSON.parse(sessionStorage.getItem("usuario_aqua"));
  if (!usuario || !getToken()) return null;
  return usuario;
};

export const iniciarSesion = (usuario, token) => {
  sessionStorage.setItem("usuario_aqua", JSON.stringify(usuario));
  if (token) sessionStorage.setItem("token_aqua", token);
};

export const cerrarSesion = () => {
  sessionStorage.removeItem("usuario_aqua");
  sessionStorage.removeItem("token_aqua");
};
