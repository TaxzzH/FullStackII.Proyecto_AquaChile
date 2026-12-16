import { useCallback, useState } from 'react';
import { Alert, Button, Card, Col, ListGroup, Row } from 'react-bootstrap';
import EstadoCarga from '../molecules/EstadoCarga';
import FormularioEntrevista from './FormularioEntrevista';
import { useCarga } from '../../hooks/useCarga';
import { agendarEntrevista, obtenerReserva, reprogramarEntrevista } from '../../services/api';
import { puedeAgendarEntrevista } from '../../utils/permisos';

const ESTADOS_CERRADOS = ['Finalizada', 'Rechazada'];

// Hora de término para mostrarla: 10:30 + 45 minutos → 11:15
const horaTermino = (hora, minutos) => {
  const total = Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5)) + minutos;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

function Participante({ participante }) {
  const nombre = participante.nombre ? `${participante.nombre} (${participante.correo})` : participante.correo;
  return (
    <ListGroup.Item>
      <span className="fw-semibold">{participante.rol}:</span> {nombre}
      <div className="small text-body-secondary">
        {participante.invitadoComo
          ? participante.invitadoComo === participante.correo
            ? 'Invitación enviada a este correo.'
            : `Invitación enviada al correo de prueba ${participante.invitadoComo}.`
          : 'Sin invitación: cuenta ficticia y sin correo de prueba configurado.'}
      </div>
    </ListGroup.Item>
  );
}

// Entrevista psicolaboral en Google Calendar con enlace de Meet: consultar, agendar y reprogramar
function AgendaEntrevista({ solicitud, usuario }) {
  const cargar = useCallback(() => obtenerReserva(solicitud.id), [solicitud.id]);
  const { datos, cargando, error, recargar } = useCarga(cargar);
  const [editando, setEditando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorAccion, setErrorAccion] = useState('');
  const [mensaje, setMensaje] = useState('');

  const reserva = datos?.reserva ?? null;
  const cerrada = ESTADOS_CERRADOS.includes(solicitud.estado);
  const puedeAgendar = puedeAgendarEntrevista(usuario, solicitud) && !cerrada;

  const handleGuardar = async (datosEntrevista) => {
    setEnviando(true);
    setErrorAccion('');
    setMensaje('');
    try {
      const resultado = reserva
        ? await reprogramarEntrevista(solicitud.id, datosEntrevista)
        : await agendarEntrevista(solicitud.id, datosEntrevista);
      setMensaje(resultado.mensaje);
      setEditando(false);
      await recargar();
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const abrirFormulario = () => {
    setMensaje('');
    setErrorAccion('');
    setEditando(true);
  };

  return (
    <Card className="mt-4">
      <Card.Header className="fw-semibold">Entrevista psicolaboral (Google Calendar y Meet)</Card.Header>
      <Card.Body>
        <EstadoCarga cargando={cargando} error={error} hayDatos={Boolean(datos)} onReintentar={recargar}>
          {mensaje && <Alert variant="success" dismissible onClose={() => setMensaje('')}>{mensaje}</Alert>}
          {errorAccion && <Alert variant="danger">{errorAccion}</Alert>}

          {editando ? (
            <FormularioEntrevista
              solicitud={solicitud}
              reserva={reserva}
              enviando={enviando}
              onGuardar={handleGuardar}
              onCancelar={() => setEditando(false)}
            />
          ) : reserva ? (
            <>
              <Row>
                <Col xs={12} md={6} className="mb-3">
                  <div className="dato-etiqueta">Fecha y hora (hora de Chile)</div>
                  <div>
                    {reserva.fecha} · {reserva.hora} a {horaTermino(reserva.hora, reserva.duracionMinutos)} ({reserva.duracionMinutos} min)
                  </div>
                </Col>
                <Col xs={12} md={6} className="mb-3">
                  <div className="dato-etiqueta">Estado de la reserva</div>
                  <div>
                    <span className="estado estado-proceso">{reserva.estado}</span>
                    {reserva.reprogramaciones > 0 && (
                      <span className="small text-body-secondary ms-2">
                        Reprogramada {reserva.reprogramaciones} {reserva.reprogramaciones === 1 ? 'vez' : 'veces'}
                      </span>
                    )}
                  </div>
                </Col>
              </Row>
              <div className="dato-etiqueta mb-1">Participantes</div>
              <ListGroup className="mb-3">
                {reserva.participantes.map((p, i) => <Participante key={`${p.rol}-${i}`} participante={p} />)}
              </ListGroup>
              <div className="d-flex flex-wrap gap-2">
                {reserva.meetUrl && (
                  <a href={reserva.meetUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                    Unirse a Google Meet
                  </a>
                )}
                {reserva.calendarUrl && (
                  <a href={reserva.calendarUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline-secondary">
                    Ver en Google Calendar
                  </a>
                )}
                {puedeAgendar && <Button variant="outline-secondary" onClick={abrirFormulario}>Reprogramar</Button>}
              </div>
              <div className="small text-body-secondary mt-2">Última actualización: {reserva.actualizadoEn}</div>
            </>
          ) : (
            <>
              <p className="text-body-secondary">
                {cerrada
                  ? 'La solicitud está cerrada y no tiene una entrevista agendada.'
                  : 'Aún no hay una entrevista agendada para esta solicitud.'}
              </p>
              {puedeAgendar && <Button variant="primary" onClick={abrirFormulario}>Agendar entrevista</Button>}
            </>
          )}
        </EstadoCarga>
      </Card.Body>
    </Card>
  );
}

export default AgendaEntrevista;
