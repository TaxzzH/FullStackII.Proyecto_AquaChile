import { useState } from 'react';
import { Alert, Button, Card, Form, Table } from 'react-bootstrap';
import EstadoCarga from '../components/molecules/EstadoCarga';
import PlantillaPagina from '../components/templates/PlantillaPagina';
import { useCarga } from '../hooks/useCarga';
import { actualizarUsuario, crearUsuario, eliminarUsuario, obtenerUsuarios } from '../services/api';

const ROLES = ['Administrador', 'Analista', 'Evaluador', 'Jefatura'];
const FORMULARIO_VACIO = { nombre: '', correo: '', password: '', rol: 'Jefatura' };

function Usuarios({ usuarioActual }) {
  const { datos: usuarios, cargando, error, recargar } = useCarga(obtenerUsuarios);
  const [formulario, setFormulario] = useState(FORMULARIO_VACIO);
  const [rolesEditados, setRolesEditados] = useState({});
  const [procesandoId, setProcesandoId] = useState(null);
  const [procesandoCreacion, setProcesandoCreacion] = useState(false);
  const [aviso, setAviso] = useState(null);

  const handleCrear = async (evento) => {
    evento.preventDefault();
    setProcesandoCreacion(true);
    setAviso(null);
    try {
      await crearUsuario(formulario);
      setFormulario(FORMULARIO_VACIO);
      setAviso({ tipo: 'success', texto: 'La cuenta fue creada correctamente.' });
      await recargar();
    } catch (err) {
      setAviso({ tipo: 'danger', texto: err.message });
    } finally {
      setProcesandoCreacion(false);
    }
  };

  const handleCambiarRol = async (usuario) => {
    const rol = rolesEditados[usuario.id] ?? usuario.rol;
    if (rol === usuario.rol) return;
    setProcesandoId(usuario.id);
    setAviso(null);
    try {
      await actualizarUsuario(usuario.id, { rol });
      setAviso({ tipo: 'success', texto: `El rol de ${usuario.nombre} se actualizó a ${rol}.` });
      await recargar();
    } catch (err) {
      setAviso({ tipo: 'danger', texto: err.message });
    } finally {
      setProcesandoId(null);
    }
  };

  const handleCambiarEstado = async (usuario) => {
    const activo = !usuario.activo;
    if (!activo && !window.confirm(`¿Desactivar la cuenta de ${usuario.nombre}? Se cerrará su acceso al sistema.`)) return;
    setProcesandoId(usuario.id);
    setAviso(null);
    try {
      await actualizarUsuario(usuario.id, { activo });
      setAviso({ tipo: 'success', texto: `La cuenta de ${usuario.nombre} quedó ${activo ? 'activa' : 'inactiva'}.` });
      await recargar();
    } catch (err) {
      setAviso({ tipo: 'danger', texto: err.message });
    } finally {
      setProcesandoId(null);
    }
  };

  const handleEliminar = async (usuario) => {
    if (!window.confirm(`¿Eliminar permanentemente la cuenta de ${usuario.nombre}?`)) return;
    setProcesandoId(usuario.id);
    setAviso(null);
    try {
      await eliminarUsuario(usuario.id);
      setAviso({ tipo: 'success', texto: `La cuenta de ${usuario.nombre} fue eliminada.` });
      await recargar();
    } catch (err) {
      setAviso({ tipo: 'danger', texto: err.message });
    } finally {
      setProcesandoId(null);
    }
  };

  return (
    <PlantillaPagina
      titulo="Administrar usuarios"
      descripcion="Crea cuentas internas, asigna roles, activa o desactiva el acceso y elimina cuentas."
    >
      {aviso && <Alert variant={aviso.tipo} dismissible onClose={() => setAviso(null)}>{aviso.texto}</Alert>}

      <Card className="mb-4">
        <Card.Body>
          <Card.Title>Crear usuario</Card.Title>
          <Form onSubmit={handleCrear}>
            <div className="row g-3">
              <Form.Group className="col-md-3" controlId="usuarioNombre">
                <Form.Label>Nombre</Form.Label>
                <Form.Control
                  required
                  maxLength={150}
                  value={formulario.nombre}
                  onChange={(evento) => setFormulario({ ...formulario, nombre: evento.target.value })}
                />
              </Form.Group>
              <Form.Group className="col-md-3" controlId="usuarioCorreo">
                <Form.Label>Correo</Form.Label>
                <Form.Control
                  required
                  type="email"
                  maxLength={150}
                  value={formulario.correo}
                  onChange={(evento) => setFormulario({ ...formulario, correo: evento.target.value })}
                />
              </Form.Group>
              <Form.Group className="col-md-3" controlId="usuarioPassword">
                <Form.Label>Contraseña inicial</Form.Label>
                <Form.Control
                  required
                  type="password"
                  minLength={8}
                  value={formulario.password}
                  onChange={(evento) => setFormulario({ ...formulario, password: evento.target.value })}
                />
              </Form.Group>
              <Form.Group className="col-md-2" controlId="usuarioRol">
                <Form.Label>Rol</Form.Label>
                <Form.Select
                  value={formulario.rol}
                  onChange={(evento) => setFormulario({ ...formulario, rol: evento.target.value })}
                >
                  {ROLES.map((rol) => <option key={rol}>{rol}</option>)}
                </Form.Select>
              </Form.Group>
              <div className="col-md-1 d-flex align-items-end">
                <Button type="submit" disabled={procesandoCreacion}>
                  {procesandoCreacion ? 'Creando...' : 'Crear'}
                </Button>
              </div>
            </div>
          </Form>
        </Card.Body>
      </Card>

      <h2 className="h4">Cuentas registradas</h2>
      <EstadoCarga cargando={cargando} error={error} hayDatos={Boolean(usuarios)} onReintentar={recargar}>
        {usuarios && (
          <Card>
            <Table responsive hover className="tabla-aqua align-middle mb-0">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((usuario) => (
                  <tr key={usuario.id}>
                    <td className="fw-bold">{usuario.nombre}</td>
                    <td>{usuario.correo}</td>
                    <td>
                      <div className="d-flex gap-2">
                        <Form.Select
                          aria-label={`Rol de ${usuario.nombre}`}
                          value={rolesEditados[usuario.id] ?? usuario.rol}
                          disabled={procesandoId === usuario.id || !usuario.activo || usuario.id === usuarioActual.id}
                          onChange={(evento) => setRolesEditados({ ...rolesEditados, [usuario.id]: evento.target.value })}
                        >
                          {ROLES.map((rol) => <option key={rol}>{rol}</option>)}
                        </Form.Select>
                        <Button
                          variant="outline-secondary"
                          disabled={procesandoId === usuario.id || !usuario.activo || usuario.id === usuarioActual.id || (rolesEditados[usuario.id] ?? usuario.rol) === usuario.rol}
                          onClick={() => handleCambiarRol(usuario)}
                        >
                          Guardar
                        </Button>
                      </div>
                    </td>
                    <td>
                      <div className="d-flex gap-2">
                        <Button
                          variant={usuario.activo ? 'outline-danger' : 'outline-success'}
                          size="sm"
                          disabled={procesandoId === usuario.id || usuario.id === usuarioActual.id}
                          onClick={() => handleCambiarEstado(usuario)}
                        >
                          {usuario.activo ? 'Desactivar' : 'Activar'}
                        </Button>
                        <Button
                          variant="outline-danger"
                          size="sm"
                          disabled={procesandoId === usuario.id || usuario.id === usuarioActual.id}
                          aria-label={`Eliminar cuenta de ${usuario.nombre}`}
                          onClick={() => handleEliminar(usuario)}
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="16"
                            height="16"
                            fill="currentColor"
                            viewBox="0 0 16 16"
                            aria-hidden="true"
                          >
                            <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0z" />
                            <path d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1 0-2H5.5l1-1h3l1 1h3a1 1 0 0 1 1 1M4 4v9a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4zM5.5 2l-.5.5h6L10.5 2z" />
                          </svg>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )}
      </EstadoCarga>
    </PlantillaPagina>
  );
}

export default Usuarios;
