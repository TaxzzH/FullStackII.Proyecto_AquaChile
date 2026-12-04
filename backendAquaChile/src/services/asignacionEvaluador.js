export const seleccionarEvaluadorMenosCargado = (evaluadores) => {
  if (!Array.isArray(evaluadores) || evaluadores.length === 0) return null;

  const seleccionado = evaluadores.reduce((menosCargado, actual) => {
    const cargaActual = Number(actual.solicitudesAsignadas);
    const cargaMenosCargado = Number(menosCargado.solicitudesAsignadas);
    if (cargaActual < cargaMenosCargado) return actual;
    if (cargaActual === cargaMenosCargado && Number(actual.id) < Number(menosCargado.id)) return actual;
    return menosCargado;
  });

  return seleccionado.nombre;
};
