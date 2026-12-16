// Fecha de hoy según el reloj local, en formato AAAA-MM-DD
export const hoyISO = () => {
  const ahora = new Date();
  const mes = String(ahora.getMonth() + 1).padStart(2, "0");
  const dia = String(ahora.getDate()).padStart(2, "0");
  return `${ahora.getFullYear()}-${mes}-${dia}`;
};

const vacio = (valor) => !String(valor ?? "").trim();

export const validarIngreso = (datos) => {
  const errores = {};
  const correo = String(datos.correo ?? "").trim();
  if (!correo) {
    errores.correo = "Ingresa tu correo electrónico.";
  } else if (!/^\S+@\S+\.\S+$/.test(correo)) {
    errores.correo = "Ingresa un correo electrónico válido.";
  }
  if (vacio(datos.password)) {
    errores.password = "Ingresa tu contraseña.";
  }
  return errores;
};

export const validarCandidato =(datos, candidatos = [], idActual = null) => {
  const errores = {};
  const correo = String(datos.correo ?? "").trim().toLowerCase();

  if (vacio(datos.nombre)) {
    errores.nombre = "Ingresa el nombre del candidato.";
  } else if (datos.nombre.trim().length < 3) {
    errores.nombre = "El nombre debe tener al menos 3 caracteres.";
  }

  if (!correo) {
    errores.correo = "Ingresa el correo electrónico.";
  } else if (!/^\S+@\S+\.\S+$/.test(correo)) {
    errores.correo = "Ingresa un correo válido, por ejemplo nombre@ejemplo.cl.";
  } else if (candidatos.some((c) => c.id !== idActual && c.correo?.toLowerCase() === correo)) {
    errores.correo = "Ya existe un candidato registrado con este correo.";
  }

  if (vacio(datos.telefono)) {
    errores.telefono = "Ingresa el teléfono.";
  } else if (!/^(\+?56)?\s?9\s?\d{4}\s?\d{4}$/.test(datos.telefono.trim())) {
    errores.telefono = "Ingresa un celular chileno, por ejemplo +56 9 1234 5678.";
  }

  if (vacio(datos.cargo)) errores.cargo = "Ingresa el cargo al que postula.";
  if (vacio(datos.familiaCargo)) errores.familiaCargo = "Selecciona la familia de cargo.";

  return errores;
};

export const validarSolicitud = (datos) => {
  const errores = {};

  if (vacio(datos.candidatoId)) errores.candidatoId = "Selecciona un candidato.";
  if (vacio(datos.cargo)) errores.cargo = "Ingresa el cargo.";
  if (vacio(datos.familiaCargo)) errores.familiaCargo = "Selecciona la familia de cargo.";
  if (vacio(datos.evaluador)) errores.evaluador = "Selecciona un profesional responsable.";

  if (vacio(datos.fechaSolicitud)) {
    errores.fechaSolicitud = "Ingresa la fecha de solicitud.";
  } else if (datos.fechaSolicitud > hoyISO()) {
    errores.fechaSolicitud = "La fecha de solicitud no puede ser futura.";
  }

  return errores;
};

export const validarEvaluacion = (datos, fechaSolicitud) => {
  const errores = {};
  const esCierre = datos.estado === "Finalizada" || datos.estado === "Rechazada";

  if (vacio(datos.estado)) errores.estado = "Selecciona el estado de la evaluación.";

  if (vacio(datos.fechaEvaluacion)) {
    errores.fechaEvaluacion = "Ingresa la fecha de evaluación.";
  } else if (fechaSolicitud && datos.fechaEvaluacion < fechaSolicitud) {
    errores.fechaEvaluacion = "La fecha de evaluación no puede ser anterior a la solicitud.";
  } else if (esCierre && datos.fechaEvaluacion > hoyISO()) {
    errores.fechaEvaluacion = "Una evaluación cerrada no puede tener fecha futura.";
  }

  if (esCierre && vacio(datos.observaciones)) {
    errores.observaciones = "Ingresa el resultado u observaciones para finalizar.";
  }

  return errores;
};

// Separa los correos adicionales escritos con comas, punto y coma o saltos de línea
export const separarCorreos = (texto) =>
  String(texto ?? "")
    .split(/[,;\n]/)
    .map((correo) => correo.trim())
    .filter(Boolean);

// Mismas reglas que el backend: fecha y hora futuras, dentro de la jornada (08:00 a 20:00) y al menos un participante
export const validarEntrevista = (datos, ahora = new Date()) => {
  const errores = {};
  const aMinutos = (hora) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

  if (vacio(datos.fecha)) errores.fecha = "Selecciona la fecha de la entrevista.";
  if (![30, 45, 60, 90].includes(Number(datos.duracionMinutos))) errores.duracionMinutos = "Selecciona la duración.";
  if (vacio(datos.hora)) {
    errores.hora = "Selecciona la hora de inicio.";
  } else {
    const inicio = aMinutos(datos.hora);
    if (inicio < 8 * 60 || inicio + Number(datos.duracionMinutos) > 20 * 60) {
      errores.hora = "La entrevista debe quedar entre las 08:00 y las 20:00.";
    }
  }
  if (!errores.fecha && !errores.hora) {
    const [anio, mes, dia] = datos.fecha.split("-").map(Number);
    const [h, m] = datos.hora.split(":").map(Number);
    if (new Date(anio, mes - 1, dia, h, m) <= ahora) {
      errores.fecha = "La entrevista debe quedar en una fecha y hora futura.";
    }
  }

  const correos = separarCorreos(datos.correosAdicionales);
  const invalido = correos.find((correo) => !/^\S+@\S+\.\S+$/.test(correo));
  if (invalido) {
    errores.correosAdicionales = `El correo "${invalido}" no es válido.`;
  } else if (correos.length > 5) {
    errores.correosAdicionales = "Puedes agregar hasta 5 correos adicionales.";
  }

  if (!datos.invitarCandidato && !datos.invitarEvaluador && correos.length === 0) {
    errores.participantes = "Selecciona al menos un participante.";
  }
  return errores;
};
