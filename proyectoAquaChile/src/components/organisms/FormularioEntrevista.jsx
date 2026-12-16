import { useState } from 'react';
import { Button, Col, Form, Row } from 'react-bootstrap';
import CampoFormulario from '../molecules/CampoFormulario';
import { hoyISO, separarCorreos, validarEntrevista } from '../../utils/validaciones';

const DURACIONES = [30, 45, 60, 90].map((minutos) => ({ valor: String(minutos), texto: `${minutos} minutos` }));

// Valores iniciales: los de la reserva al reprogramar, o una propuesta al agendar por primera vez
const datosIniciales = (reserva) => {
  if (!reserva) {
    return { fecha: '', hora: '10:00', duracionMinutos: '45', invitarCandidato: true, invitarEvaluador: true, correosAdicionales: '' };
  }
  const roles = reserva.participantes.map((p) => p.rol);
  return {
    fecha: reserva.fecha,
    hora: reserva.hora,
    duracionMinutos: String(reserva.duracionMinutos),
    invitarCandidato: roles.includes('Candidato'),
    invitarEvaluador: roles.includes('Evaluador'),
    correosAdicionales: reserva.participantes.filter((p) => p.rol === 'Invitado').map((p) => p.correo).join(', '),
  };
};

// Fecha, hora, duración y participantes de la entrevista psicolaboral
function FormularioEntrevista({ solicitud, reserva, onGuardar, onCancelar, enviando = false }) {
  const [datos, setDatos] = useState(() => datosIniciales(reserva));
  const [errores, setErrores] = useState({});

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setDatos({ ...datos, [name]: type === 'checkbox' ? checked : value });
    setErrores({ ...errores, [name]: undefined, participantes: undefined });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nuevosErrores = validarEntrevista(datos);
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    onGuardar({
      fecha: datos.fecha,
      hora: datos.hora,
      duracionMinutos: Number(datos.duracionMinutos),
      invitarCandidato: datos.invitarCandidato,
      invitarEvaluador: datos.invitarEvaluador,
      correosAdicionales: separarCorreos(datos.correosAdicionales),
    });
  };

  return (
    <Form noValidate onSubmit={handleSubmit}>
      <Row>
        <Col xs={12} md={4}>
          <CampoFormulario id="fecha" etiqueta="Fecha" type="date" min={hoyISO()} value={datos.fecha} error={errores.fecha} onChange={handleChange} />
        </Col>
        <Col xs={6} md={4}>
          <CampoFormulario id="hora" etiqueta="Hora de inicio" type="time" min="08:00" max="19:30" step="900" value={datos.hora} error={errores.hora} onChange={handleChange} />
        </Col>
        <Col xs={6} md={4}>
          <CampoFormulario id="duracionMinutos" etiqueta="Duración" textoVacio="Selecciona" opciones={DURACIONES} value={datos.duracionMinutos} error={errores.duracionMinutos} onChange={handleChange} />
        </Col>
      </Row>

      <fieldset className="mb-3">
        <legend className="form-label fs-6">Participantes</legend>
        <Form.Check
          id="invitarCandidato"
          name="invitarCandidato"
          label={`Candidato: ${solicitud.nombreCandidato} (${solicitud.correo})`}
          checked={datos.invitarCandidato}
          onChange={handleChange}
        />
        <Form.Check
          id="invitarEvaluador"
          name="invitarEvaluador"
          label={`Evaluador asignado: ${solicitud.evaluador}`}
          checked={datos.invitarEvaluador}
          onChange={handleChange}
        />
        {errores.participantes && <div className="text-danger small mt-1">{errores.participantes}</div>}
      </fieldset>

      <CampoFormulario
        id="correosAdicionales"
        etiqueta="Otros participantes (opcional)"
        as="textarea"
        rows={2}
        placeholder="correo1@ejemplo.cl, correo2@ejemplo.cl"
        value={datos.correosAdicionales}
        error={errores.correosAdicionales}
        onChange={handleChange}
      />
      <Form.Text className="d-block mb-3">
        Las cuentas ficticias (@aquachile.cl, @ejemplo.cl) reciben la invitación en un alias del correo de prueba del proyecto.
        Google Calendar envía la invitación con el enlace de Meet.
      </Form.Text>

      <div className="d-flex justify-content-end gap-2">
        <Button type="button" variant="outline-secondary" onClick={onCancelar}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={enviando}>
          {enviando ? 'Guardando en Google Calendar...' : reserva ? 'Reprogramar entrevista' : 'Agendar entrevista'}
        </Button>
      </div>
    </Form>
  );
}

export default FormularioEntrevista;
