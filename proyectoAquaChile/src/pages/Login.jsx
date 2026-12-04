import { useState } from 'react';
import { Alert, Card, Col, Container, Row } from 'react-bootstrap';
import { Navigate } from 'react-router-dom';
import FormularioIngreso from '../components/organisms/FormularioIngreso';
import { useCarga } from '../hooks/useCarga';
import { iniciarSesionApi, obtenerUsuariosDemo } from '../services/api';

function Login({ usuario, onIngresar }) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const { datos: usuariosDemo, error: errorUsuarios } = useCarga(obtenerUsuariosDemo);

  if (usuario) return <Navigate to="/" replace />;

  const handleSubmit = async ({ correo, password }) => {
    setCargando(true);
    setError('');
    try {
      const sesion = await iniciarSesionApi(correo, password);
      onIngresar(sesion);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <Container className="mt-5">
      <Row className="justify-content-center">
        <Col xs={12} sm={10} md={7} lg={5}>
          <Card>
            <Card.Body>
              <h1 className="h4 mb-2">Ingreso al sistema</h1>
              <p className="text-body-secondary">
                Acceso interno autenticado con JWT para el equipo de Reclutamiento y Selección.
              </p>
              {errorUsuarios && <Alert variant="warning">{errorUsuarios}</Alert>}
              <FormularioIngreso
                usuarios={usuariosDemo ?? []}
                cargando={cargando}
                errorServidor={error}
                onIngresar={handleSubmit}
              />
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default Login;
