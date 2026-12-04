import { useState } from 'react';
import { Alert, Badge, Button, Card, Form, ListGroup } from 'react-bootstrap';
import { sugerirGuiaEntrevista } from '../../services/api';

const LIMITE = 1500;

// Nombres legibles de los campos que se enviaron a la IA
const ETIQUETAS = {
  cargo: 'Cargo',
  familiaCargo: 'Familia de cargo',
  descripcion: 'Descripción de la oferta',
  funciones: 'Funciones',
  requisitos: 'Requisitos',
  antecedentesAnonimizados: 'Tus notas (anonimizadas)',
};

const textoParaCopiar = (guia, usuario) =>
  [
    'Guía de entrevista (sugerencias de IA revisadas por una persona)',
    `Revisada por: ${usuario?.nombre ?? 'Sin identificar'}`,
    '',
    ...guia.preguntas.map((p, i) => `${i + 1}. ${p.pregunta}\n   Criterio: ${p.criterio}. Observar: ${p.queObservar}`),
  ].join('\n');

// Apoyo al analista: propone criterios y preguntas de entrevista. No evalúa ni decide.
function AsistenteIA({ solicitud, usuario }) {
  const [antecedentes, setAntecedentes] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [guia, setGuia] = useState(null);
  const [revisado, setRevisado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const generar = async () => {
    setCargando(true);
    setError('');
    setRevisado(false);
    setCopiado(false);
    try {
      setGuia(await sugerirGuiaEntrevista(solicitud.id, antecedentes));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoParaCopiar(guia, usuario));
      setCopiado(true);
    } catch {
      setError('No se pudo copiar automáticamente. Selecciona el texto y cópialo manualmente.');
    }
  };

  return (
    <Card className="mt-4">
      <Card.Header className="d-flex align-items-center gap-2">
        <span className="fw-semibold">Asistente de entrevista con IA</span>
        <Badge bg="secondary">Orientativo</Badge>
      </Card.Header>
      <Card.Body>
        <p className="text-body-secondary">
          Propone criterios y preguntas para la entrevista a partir de los requisitos del cargo, usando Google Gemini.
          <strong> No evalúa al postulante ni decide su contratación o descarte.</strong> Solo se envían datos del cargo:
          nunca el nombre, el contacto, el CV ni las observaciones.
        </p>

        <Form.Group className="mb-3" controlId="antecedentesIA">
          <Form.Label>Notas para orientar las preguntas (opcional)</Form.Label>
          <Form.Control
            as="textarea"
            rows={2}
            maxLength={LIMITE}
            value={antecedentes}
            onChange={(e) => setAntecedentes(e.target.value)}
            placeholder="Ej.: experiencia previa en control de calidad. No escribas datos personales."
          />
          <Form.Text>
            Antes de enviar se eliminan automáticamente correos, teléfonos y RUT. {antecedentes.length}/{LIMITE}
          </Form.Text>
        </Form.Group>

        <Button variant="outline-primary" disabled={cargando} onClick={generar}>
          {cargando ? 'Generando sugerencias...' : guia ? 'Generar de nuevo' : 'Generar guía de entrevista'}
        </Button>
        {cargando && (
          <span className="ms-2 small text-body-secondary">Puede tardar hasta un minuto si el servicio está con alta demanda.</span>
        )}

        {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}

        {guia && (
          <div className="mt-4">
            <Alert variant="warning">
              <strong>Revisión humana obligatoria.</strong> {guia.advertencia} La IA puede equivocarse u omitir aspectos
              relevantes del cargo.
            </Alert>

            {guia.resumenCargo && <p>{guia.resumenCargo}</p>}

            <h3 className="h6">Criterios sugeridos</h3>
            <ul>
              {guia.criterios.map((c) => (
                <li key={c.nombre}>
                  <strong>{c.nombre}:</strong> {c.motivo}
                </li>
              ))}
            </ul>

            <h3 className="h6">Preguntas sugeridas</h3>
            <ListGroup as="ol" numbered className="mb-3">
              {guia.preguntas.map((p) => (
                <ListGroup.Item as="li" key={p.pregunta}>
                  {p.pregunta}
                  <div className="small text-body-secondary">
                    Criterio: {p.criterio}. Qué observar: {p.queObservar}
                  </div>
                </ListGroup.Item>
              ))}
            </ListGroup>

            {guia.alertas.length > 0 && (
              <>
                <h3 className="h6">Limitaciones detectadas por la IA</h3>
                <ul>
                  {guia.alertas.map((a) => <li key={a}>{a}</li>)}
                </ul>
              </>
            )}

            <details className="mb-3">
              <summary>Criterios y datos usados por la IA</summary>
              <div className="mt-2 small">
                <div className="dato-etiqueta">Datos enviados a {guia.transparencia.modelo}</div>
                <ul>
                  {Object.entries(guia.transparencia.datosEnviados).map(([campo, valor]) => (
                    <li key={campo}>
                      <strong>{ETIQUETAS[campo] ?? campo}:</strong> {valor}
                    </li>
                  ))}
                </ul>
                {guia.transparencia.datosEliminados.length > 0 && (
                  <p>Se eliminaron de tus notas: {guia.transparencia.datosEliminados.join(', ')}.</p>
                )}
                <div className="dato-etiqueta">No se enviaron</div>
                <ul>
                  {guia.transparencia.datosExcluidos.map((d) => <li key={d}>{d}</li>)}
                </ul>
                <div className="dato-etiqueta">Instrucciones que sigue el modelo</div>
                <ul className="mb-0">
                  {guia.transparencia.instrucciones.map((i) => <li key={i}>{i}</li>)}
                </ul>
              </div>
            </details>

            <Form.Check
              id="revisionIA"
              className="mb-2"
              checked={revisado}
              onChange={(e) => {
                setRevisado(e.target.checked);
                setCopiado(false);
              }}
              label="Revisé estas sugerencias y las adaptaré con mi criterio profesional antes de usarlas."
            />
            <Button variant="outline-secondary" size="sm" disabled={!revisado} onClick={copiar}>
              Copiar preguntas revisadas
            </Button>
            {copiado && <span className="ms-2 small text-success">Preguntas copiadas.</span>}
          </div>
        )}
      </Card.Body>
    </Card>
  );
}

export default AsistenteIA;
