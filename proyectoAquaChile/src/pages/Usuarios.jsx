import { useState } from 'react';
import { Alert, Button, Card, Form, Table } from 'react-bootstrap';
import EstadoCarga from '../components/molecules/EstadoCarga';
import PlantillaPagina from '../components/templates/PlantillaPagina';
import { useCarga } from '../hooks/useCarga';
import { actualizarUsuario, crearUsuario, obtenerUsuarios } from '../services/api';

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

  return (
    <PlantillaPagina
      titulo="Administrar usuarios"
      descripcion="Crea cuentas internas, asigna roles y activa o desactiva el acceso."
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
                      <Button
                        variant={usuario.activo ? 'outline-danger' : 'outline-success'}
                        size="sm"
                        disabled={procesandoId === usuario.id || usuario.id === usuarioActual.id}
                        onClick={() => handleCambiarEstado(usuario)}
                      >
                        {usuario.activo ? 'Desactivar' : 'Activar'}
                      </Button>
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
