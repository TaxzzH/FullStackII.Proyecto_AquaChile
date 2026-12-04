import { useCallback, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { Link, useNavigate, useParams } from 'react-router-dom';
import EstadoCarga from '../components/molecules/EstadoCarga';
import PlantillaPagina from '../components/templates/PlantillaPagina';
import { familiasCargo } from '../data/catalogos';
import { useCarga } from '../hooks/useCarga';
import { actualizarOferta, crearOferta, obtenerOferta } from '../services/api';
import { hoyISO } from '../utils/validaciones';

const OFERTA_VACIA = {
  cargo: '',
  categoria: '',
  ubicacion: '',
  modalidad: 'Presencial',
  fechaPublicacion: hoyISO(),
  cupos: 1,
  descripcion: '',
  funciones: '',
  requisitos: '',
  beneficios: '',
  sueldo: '',
  publicada: false,
};

function CamposOferta({ ofertaInicial }) {
  const navigate = useNavigate();
  const [datos, setDatos] = useState(() => ({ ...OFERTA_VACIA, ...ofertaInicial }));
  const [enviando, setEnviando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState('');
  const id = ofertaInicial?.id;

  const handleChange = (event) => {
    const { name, value, checked, type } = event.target;
    setDatos((actuales) => ({ ...actuales, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setEnviando(true);
    setErrorGuardar('');
    try {
      if (id) {
        await actualizarOferta(id, datos);
      } else {
        await crearOferta(datos);
      }
      navigate('/ofertas/administracion', {
        state: { mensaje: `Oferta ${datos.cargo} ${id ? 'actualizada' : 'creada'}.` },
      });
    } catch (err) {
      setErrorGuardar(err.message);
      setEnviando(false);
    }
  };

  return (
    <Card>
      <Card.Body>
        {errorGuardar && <Alert variant="danger">{errorGuardar}</Alert>}
        <Form onSubmit={handleSubmit}>
          <Row>
            <Col md={6}>
              <Form.Group className="mb-3" controlId="cargo">
                <Form.Label>Cargo</Form.Label>
                <Form.Control name="cargo" value={datos.cargo} onChange={handleChange} required maxLength={150} />
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3" controlId="categoria">
                <Form.Label>Categoría / familia</Form.Label>
                <Form.Select name="categoria" value={datos.categoria} onChange={handleChange} required>
                  <option value="">Selecciona una categoría</option>
                  {familiasCargo.map((familia) => <option key={familia}>{familia}</option>)}
                </Form.Select>
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3" controlId="ubicacion">
                <Form.Label>Ubicación</Form.Label>
                <Form.Control name="ubicacion" value={datos.ubicacion} onChange={handleChange} required maxLength={150} />
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3" controlId="modalidad">
                <Form.Label>Modalidad</Form.Label>
                <Form.Select name="modalidad" value={datos.modalidad} onChange={handleChange} required>
                  <option>Presencial</option>
                  <option>Híbrida</option>
                  <option>Remota</option>
                </Form.Select>
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3" controlId="fechaPublicacion">
                <Form.Label>Fecha de publicación</Form.Label>
                <Form.Control name="fechaPublicacion" type="date" value={datos.fechaPublicacion} onChange={handleChange} required />
              </Form.Group>
            </Col>
            <Col md={6}>
              <Form.Group className="mb-3" controlId="cupos">
                <Form.Label>Cupos</Form.Label>
                <Form.Control name="cupos" type="number" min="1" step="1" value={datos.cupos} onChange={handleChange} required />
              </Form.Group>
            </Col>
            {[
              ['descripcion', 'Descripción'],
              ['funciones', 'Funciones principales'],
              ['requisitos', 'Requisitos'],
              ['beneficios', 'Beneficios'],
              ['sueldo', 'Sueldo o rango salarial'],
            ].map(([campo, etiqueta]) => (
              <Col xs={12} key={campo}>
                <Form.Group className="mb-3" controlId={campo}>
                  <Form.Label>{etiqueta}</Form.Label>
                  <Form.Control
                    as={campo === 'sueldo' ? 'input' : 'textarea'}
                    rows={campo === 'sueldo' ? undefined : 3}
                    name={campo}
                    value={datos[campo]}
                    onChange={handleChange}
                    required
                  />
                </Form.Group>
              </Col>
            ))}
          </Row>
          <Form.Check
            className="mb-3"
            id="publicada"
            name="publicada"
            label="Publicar oferta al guardar"
            checked={Boolean(datos.publicada)}
            onChange={handleChange}
          />
          <div className="d-flex gap-2">
            <Button type="submit" variant="primary" disabled={enviando}>
              {enviando ? 'Guardando...' : 'Guardar oferta'}
            </Button>
            <Button as={Link} to="/ofertas/administracion" variant="outline-secondary">Cancelar</Button>
          </div>
        </Form>
      </Card.Body>
    </Card>
  );
}

function OfertaForm() {
  const { id } = useParams();
  const cargar = useCallback(() => (id ? obtenerOferta(id) : Promise.resolve(null)), [id]);
  const { datos: oferta, cargando, error, recargar } = useCarga(cargar);

  return (
    <PlantillaPagina titulo={id ? 'Editar oferta' : 'Nueva oferta'}>
      {id ? (
        <EstadoCarga cargando={cargando} error={error} hayDatos={Boolean(oferta)} onReintentar={recargar}>
          {oferta && <CamposOferta key={oferta.id} ofertaInicial={oferta} />}
        </EstadoCarga>
      ) : (
        <CamposOferta ofertaInicial={null} />
      )}
    </PlantillaPagina>
  );
}

export default OfertaForm;
