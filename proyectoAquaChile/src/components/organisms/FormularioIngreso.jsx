import { useState } from 'react';
import { Alert, Button, Form } from 'react-bootstrap';
import { validarIngreso } from '../../utils/validaciones';

function FormularioIngreso({ usuarios = [], cargando = false, errorServidor = '', onIngresar }) {
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [errores, setErrores] = useState({});

  const handleSubmit = (e) => {
    e.preventDefault();
    const nuevosErrores = validarIngreso({ correo, password });
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    onIngresar({ correo: correo.trim().toLowerCase(), password });
  };

  const autocompletarDemo = (u) => {
    setCorreo(u.correo);
    setPassword('AquaChile2026!');
    setErrores({});
  };

  return (
    <Form noValidate onSubmit={handleSubmit}>
      {errorServidor && <Alert variant="danger">{errorServidor}</Alert>}

      <Form.Group className="mb-3" controlId="correo">
        <Form.Label>Correo electrónico</Form.Label>
        <Form.Control
          type="email"
          placeholder="usuario@aquachile.cl"
          value={correo}
          isInvalid={Boolean(errores.correo)}
          onChange={(e) => {
            setCorreo(e.target.value);
            setErrores((prev) => ({ ...prev, correo: '' }));
          }}
        />
        <Form.Control.Feedback type="invalid">{errores.correo}</Form.Control.Feedback>
      </Form.Group>

      <Form.Group className="mb-3" controlId="password">
        <Form.Label>Contraseña</Form.Label>
        <Form.Control
          type="password"
          placeholder="Ingresa tu contraseña"
          value={password}
          isInvalid={Boolean(errores.password)}
          onChange={(e) => {
            setPassword(e.target.value);
            setErrores((prev) => ({ ...prev, password: '' }));
          }}
        />
        <Form.Control.Feedback type="invalid">{errores.password}</Form.Control.Feedback>
      </Form.Group>

      <Button type="submit" variant="primary" className="w-100" disabled={cargando}>
        {cargando ? 'Ingresando...' : 'Ingresar'}
      </Button>

      {usuarios.length > 0 && (
        <div className="mt-3 pt-3 border-top">
          <p className="small text-body-secondary mb-2">
            Credenciales ficticias de prueba (clave: <code>AquaChile2026!</code>):
          </p>
          <div className="d-flex flex-wrap gap-1">
            {usuarios.map((u) => (
              <Button
                key={u.id}
                type="button"
                size="sm"
                variant="outline-secondary"
                onClick={() => autocompletarDemo(u)}
              >
                {u.nombre} ({u.rol})
              </Button>
            ))}
          </div>
        </div>
      )}
    </Form>
  );
}

export default FormularioIngreso;
