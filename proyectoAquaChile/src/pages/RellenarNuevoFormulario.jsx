import { useCallback, useState } from 'react';
import { Alert, Button, Card, Container } from 'react-bootstrap';
import { Link, useSearchParams } from 'react-router-dom';
import logoAC from '../assets/Logo_AquaChile.png';
import logoACW from '../assets/Logo_AquaChileWhite.png';
import FormularioPostulacion from '../components/organisms/FormularioPostulacion';
import EstadoCarga from '../components/molecules/EstadoCarga';
import { useCarga } from '../hooks/useCarga';
import { enviarPostulacion, obtenerOfertaPublicada } from '../services/api';

function RellenarNuevoFormulario({ tema }) {
  const [parametros] = useSearchParams();
  const ofertaId = parametros.get('ofertaId');
  const cargarOferta = useCallback(
    () => (ofertaId ? obtenerOfertaPublicada(ofertaId) : Promise.resolve(null)),
    [ofertaId]
  );
  const { datos: oferta, cargando, error, recargar } = useCarga(cargarOferta);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [errorEnviar, setErrorEnviar] = useState('');
  const [errorAvisoInterno, setErrorAvisoInterno] = useState(false);

  const handleGuardar = async ({ cv, ...datos }) => {
    const formulario = new FormData();
    Object.entries(datos).forEach(([campo, valor]) => formulario.append(campo, String(valor)));
    formulario.append('cv', cv);

    setEnviando(true);
    setErrorEnviar('');
    try {
      const resultado = await enviarPostulacion(formulario);
      setErrorAvisoInterno(resultado.notificacion?.enviada === false);
      setEnviado(true);
    } catch (err) {
      setErrorEnviar(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="pagina-publica">
      <Container className="contenido">
        <div className="text-center mb-4">
          <Link to="/ofertas" aria-label="Volver al portal de ofertas">
            <img className="logo mb-3" src={tema === 'dark' ? logoACW : logoAC} alt="AquaChile" />
          </Link>
          <h1 className="h3">Postulación a AquaChile</h1>
          <p className="text-body-secondary">
            Completa tus antecedentes y adjunta tu CV para postular a una oferta.
          </p>
        </div>

        <EstadoCarga cargando={cargando} error={error} hayDatos={Boolean(oferta)} onReintentar={recargar}>
          {oferta && (
            <Card>
              <Card.Body className="p-4">
                {enviado ? (
                  <div className="text-center">
                    <h2 className="h4 mb-3">Recibimos tu postulación</h2>
                    <p className="text-body-secondary">
                      Tu postulación a {oferta.cargo} quedó registrada. El equipo revisará tus antecedentes.
                    </p>
                    {errorAvisoInterno && (
                      <Alert variant="warning">
                        La postulación quedó registrada, pero no se pudo enviar el aviso interno. El equipo deberá revisar los registros del servidor.
                      </Alert>
                    )}
                    <Button as={Link} to="/ofertas" variant="outline-secondary">Volver a las ofertas</Button>
                  </div>
                ) : (
                  <>
                    <h2 className="h5">{oferta.cargo}</h2>
                    <p className="text-body-secondary">{oferta.categoria} · {oferta.ubicacion}</p>
                    {errorEnviar && <Alert variant="danger">{errorEnviar}</Alert>}
                    <FormularioPostulacion oferta={oferta} enviando={enviando} onGuardar={handleGuardar} />
                  </>
                )}
              </Card.Body>
            </Card>
          )}
        </EstadoCarga>

        {!ofertaId && (
          <Alert variant="info">
            Primero selecciona una oferta desde el <Link to="/ofertas">portal de oportunidades</Link>.
          </Alert>
        )}
      </Container>
    </div>
  );
}

export default RellenarNuevoFormulario;
