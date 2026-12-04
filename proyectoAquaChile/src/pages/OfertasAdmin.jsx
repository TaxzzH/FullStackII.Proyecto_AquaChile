import { useState } from 'react';
import { Alert, Button, Card, Modal, Table } from 'react-bootstrap';
import { Link, useLocation } from 'react-router-dom';
import EstadoCarga from '../components/molecules/EstadoCarga';
import PlantillaPagina from '../components/templates/PlantillaPagina';
import { useCarga } from '../hooks/useCarga';
import { actualizarOferta, eliminarOferta, obtenerOfertas } from '../services/api';
import { puede } from '../utils/permisos';

function OfertasAdmin({ usuario }) {
  const puedeGestionar = puede(usuario, 'gestionarRegistros');
  const location = useLocation();
  const { datos: ofertas, cargando, error, recargar } = useCarga(obtenerOfertas);
  const [mensaje, setMensaje] = useState(location.state?.mensaje ?? '');
  const [errorAccion, setErrorAccion] = useState('');
  const [ofertaEliminar, setOfertaEliminar] = useState(null);
  const [procesando, setProcesando] = useState(false);

  const cambiarPublicacion = async (oferta) => {
    setProcesando(true);
    setErrorAccion('');
    setMensaje('');
    try {
      await actualizarOferta(oferta.id, { ...oferta, publicada: !oferta.publicada });
      setMensaje(`La oferta "${oferta.cargo}" quedó ${oferta.publicada ? 'despublicada' : 'publicada'}.`);
      await recargar();
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setProcesando(false);
    }
  };

  const confirmarEliminacion = async () => {
    if (!ofertaEliminar) return;
    setProcesando(true);
    setErrorAccion('');
    try {
      await eliminarOferta(ofertaEliminar.id);
      setMensaje(`La oferta "${ofertaEliminar.cargo}" fue eliminada.`);
      setOfertaEliminar(null);
      await recargar();
    } catch (err) {
      setErrorAccion(err.message);
    } finally {
      setProcesando(false);
    }
  };

  return (
    <PlantillaPagina
      titulo={puedeGestionar ? 'Administrar ofertas' : 'Ofertas laborales'}
      acciones={puedeGestionar && <Button as={Link} to="/ofertas/administracion/nueva" variant="primary">Crear oferta</Button>}
    >
      {mensaje && <Alert variant="success" dismissible onClose={() => setMensaje('')}>{mensaje}</Alert>}
      {errorAccion && <Alert variant="danger" dismissible onClose={() => setErrorAccion('')}>{errorAccion}</Alert>}

      <EstadoCarga cargando={cargando} error={error} hayDatos={Boolean(ofertas)} onReintentar={recargar}>
        {!ofertas?.length ? (
          <Alert variant="secondary">
            {puedeGestionar ? 'Aún no hay ofertas. Crea una para publicarla en el portal.' : 'Aún no hay ofertas registradas.'}
          </Alert>
        ) : (
          <Card>
            <Table responsive hover className="tabla-aqua align-middle">
              <thead>
                <tr>
                  <th>Cargo</th>
                  <th>Categoría</th>
                  <th>Ubicación</th>
                  <th>Fecha</th>
                  <th>Estado</th>
                  {puedeGestionar && <th>Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {ofertas.map((oferta) => (
                  <tr key={oferta.id}>
                    <td className="fw-bold">{oferta.cargo}</td>
                    <td>{oferta.categoria}</td>
                    <td>{oferta.ubicacion}</td>
                    <td>{oferta.fechaPublicacion}</td>
                    <td>{oferta.publicada ? 'Publicada' : 'Borrador'}</td>
                    {puedeGestionar && <td className="d-flex flex-wrap gap-2">
                      <Button as={Link} to={`/ofertas/administracion/${oferta.id}/editar`} variant="outline-secondary" size="sm">
                        Editar
                      </Button>
                      <Button
                        variant={oferta.publicada ? 'outline-secondary' : 'primary'}
                        size="sm"
                        disabled={procesando}
                        onClick={() => cambiarPublicacion(oferta)}
                      >
                        {oferta.publicada ? 'Despublicar' : 'Publicar'}
                      </Button>
                      <Button
                        variant="outline-danger"
                        size="sm"
                        disabled={procesando}
                        onClick={() => setOfertaEliminar(oferta)}
                      >
                        Eliminar
                      </Button>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )}
      </EstadoCarga>

      {puedeGestionar && <Modal show={Boolean(ofertaEliminar)} onHide={() => setOfertaEliminar(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Eliminar oferta</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          ¿Eliminar la oferta <strong>{ofertaEliminar?.cargo}</strong>? Si ya tiene postulaciones, deberá despublicarse para conservar el historial.
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setOfertaEliminar(null)} disabled={procesando}>Cancelar</Button>
          <Button variant="outline-danger" onClick={confirmarEliminacion} disabled={procesando}>
            {procesando ? 'Eliminando...' : 'Eliminar'}
          </Button>
        </Modal.Footer>
      </Modal>}
    </PlantillaPagina>
  );
}

export default OfertasAdmin;
