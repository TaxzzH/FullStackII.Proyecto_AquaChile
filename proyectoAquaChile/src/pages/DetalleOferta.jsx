import { useCallback } from 'react';
import { Button, Card, Col, Row } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import EstadoCarga from '../components/molecules/EstadoCarga';
import PlantillaPagina from '../components/templates/PlantillaPagina';
import { useCarga } from '../hooks/useCarga';
import { obtenerOfertaPublicada } from '../services/api';

function DetalleOferta() {
  const { id } = useParams();
  const cargar = useCallback(() => obtenerOfertaPublicada(id), [id]);
  const { datos: oferta, cargando, error, recargar } = useCarga(cargar);

  return (
    <PlantillaPagina
      titulo={oferta?.cargo ?? 'Detalle de oferta'}
      acciones={<Button as={Link} to="/ofertas" variant="outline-secondary">Volver a ofertas</Button>}
    >
      <EstadoCarga cargando={cargando} error={error} hayDatos={Boolean(oferta)} onReintentar={recargar}>
        {oferta && (
          <Card>
            <Card.Body>
              <p className="text-body-secondary">
                {oferta.categoria} · {oferta.ubicacion} · {oferta.modalidad}
              </p>
              <Row>
                <Col md={6}>
                  <h2 className="h5">Descripción</h2>
                  <p>{oferta.descripcion}</p>
                  <h2 className="h5">Funciones principales</h2>
                  <p>{oferta.funciones}</p>
                </Col>
                <Col md={6}>
                  <h2 className="h5">Requisitos</h2>
                  <p>{oferta.requisitos}</p>
                  <h2 className="h5">Beneficios</h2>
                  <p>{oferta.beneficios}</p>
                </Col>
              </Row>
              <p><strong>Cupos:</strong> {oferta.cupos}</p>
              <p><strong>Renta:</strong> {oferta.sueldo}</p>
              <Button as={Link} to={`/rellenarNuevoFormulario?ofertaId=${oferta.id}`} variant="primary">
                Postular a esta oferta
              </Button>
            </Card.Body>
          </Card>
        )}
      </EstadoCarga>
    </PlantillaPagina>
  );
}

export default DetalleOferta;
