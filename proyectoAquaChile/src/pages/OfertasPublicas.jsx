import { useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import EstadoCarga from '../components/molecules/EstadoCarga';
import PlantillaPagina from '../components/templates/PlantillaPagina';
import { useCarga } from '../hooks/useCarga';
import { obtenerOfertasPublicadas } from '../services/api';

function OfertasPublicas() {
  const { datos, cargando, error, recargar } = useCarga(obtenerOfertasPublicadas);
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('');

  const categorias = useMemo(
    () => [...new Set((datos ?? []).map((oferta) => oferta.categoria))].sort(),
    [datos]
  );
  const ofertasVisibles = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase();
    return (datos ?? []).filter((oferta) => {
      const coincideCategoria = !categoria || oferta.categoria === categoria;
      const texto = [oferta.cargo, oferta.categoria, oferta.ubicacion, oferta.descripcion]
        .join(' ')
        .toLocaleLowerCase();
      return coincideCategoria && (!termino || texto.includes(termino));
    });
  }, [busqueda, categoria, datos]);

  return (
    <PlantillaPagina
      titulo="Oportunidades laborales"
      descripcion="Revisa las ofertas publicadas y encuentra una oportunidad en AquaChile."
    >
      <Form className="mb-4">
        <Row className="g-3">
          <Col md={7}>
            <Form.Label htmlFor="buscar-ofertas">Buscar ofertas</Form.Label>
            <Form.Control
              id="buscar-ofertas"
              type="search"
              placeholder="Cargo, ubicación o descripción"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
            />
          </Col>
          <Col md={5}>
            <Form.Label htmlFor="categoria-ofertas">Categoría</Form.Label>
            <Form.Select id="categoria-ofertas" value={categoria} onChange={(event) => setCategoria(event.target.value)}>
              <option value="">Todas las categorías</option>
              {categorias.map((opcion) => <option key={opcion}>{opcion}</option>)}
            </Form.Select>
          </Col>
        </Row>
      </Form>

      <EstadoCarga cargando={cargando} error={error} hayDatos={Boolean(datos)} onReintentar={recargar}>
        {!ofertasVisibles.length ? (
          <Alert variant="secondary">No hay ofertas publicadas que coincidan con la búsqueda.</Alert>
        ) : (
          <Row xs={1} md={2} className="g-3">
            {ofertasVisibles.map((oferta) => (
              <Col key={oferta.id}>
                <Card className="h-100">
                  <Card.Body className="d-flex flex-column">
                    <Card.Title>{oferta.cargo}</Card.Title>
                    <Card.Subtitle className="mb-3 text-body-secondary">
                      {oferta.categoria} · {oferta.ubicacion}
                    </Card.Subtitle>
                    <Card.Text>{oferta.descripcion}</Card.Text>
                    <div className="mt-auto">
                      <p className="mb-3">
                        {oferta.modalidad} · {oferta.cupos} cupos
                      </p>
                      <Button as={Link} to={`/ofertas/${oferta.id}`} variant="primary">
                        Ver oferta
                      </Button>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </EstadoCarga>
    </PlantillaPagina>
  );
}

export default OfertasPublicas;
