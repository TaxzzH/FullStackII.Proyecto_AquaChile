import { useState } from 'react';
import { Button, Col, Form, Row } from 'react-bootstrap';
import CampoFormulario from '../molecules/CampoFormulario';
import { validarCandidato } from '../../utils/validaciones';

const CANDIDATO_VACIO = { nombre: '', correo: '', telefono: '' };
const MAX_CV_BYTES = 5 * 1024 * 1024;
const TIPOS_CV = new Map([
  ['application/pdf', '.pdf'],
  ['application/msword', '.doc'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
]);

function FormularioPostulacion({ oferta, onGuardar, enviando = false }) {
  const [datos, setDatos] = useState(CANDIDATO_VACIO);
  const [archivo, setArchivo] = useState(null);
  const [errores, setErrores] = useState({});

  const handleChange = (event) => {
    const { name, value } = event.target;
    setDatos((actuales) => ({ ...actuales, [name]: value }));
    setErrores((actuales) => ({ ...actuales, [name]: undefined }));
  };

  const handleArchivo = (event) => {
    const seleccionado = event.target.files?.[0] ?? null;
    setArchivo(seleccionado);
    setErrores((actuales) => ({ ...actuales, cv: undefined }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const candidato = {
      ...datos,
      cargo: oferta.cargo,
      familiaCargo: oferta.categoria,
    };
    const nuevosErrores = validarCandidato(candidato, []);

    if (!archivo) {
      nuevosErrores.cv = 'Adjunta tu CV para enviar la postulación.';
    } else {
      const extension = TIPOS_CV.get(archivo.type);
      if (!extension || !archivo.name.toLowerCase().endsWith(extension)) {
        nuevosErrores.cv = 'El CV debe ser un archivo PDF, DOC o DOCX.';
      } else if (archivo.size > MAX_CV_BYTES) {
        nuevosErrores.cv = 'El CV no puede superar los 5 MB.';
      }
    }

    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    onGuardar({
      ...datos,
      ofertaId: oferta.id,
      cv: archivo,
    });
  };

  return (
    <Form noValidate onSubmit={handleSubmit}>
      <Row>
        <Col md={6}>
          <CampoFormulario id="nombre" etiqueta="Nombre completo" value={datos.nombre} error={errores.nombre} onChange={handleChange} />
        </Col>
        <Col md={6}>
          <CampoFormulario id="correo" etiqueta="Correo electrónico" type="email" value={datos.correo} error={errores.correo} onChange={handleChange} />
        </Col>
        <Col md={6}>
          <CampoFormulario id="telefono" etiqueta="Teléfono" type="tel" placeholder="+56 9 1234 5678" value={datos.telefono} error={errores.telefono} onChange={handleChange} />
        </Col>
        <Col xs={12}>
          <Form.Group className="mb-3" controlId="cv">
            <Form.Label>Adjuntar CV (PDF, DOC o DOCX; máximo 5 MB)</Form.Label>
            <Form.Control
              type="file"
              name="cv"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              isInvalid={Boolean(errores.cv)}
              onChange={handleArchivo}
            />
            <Form.Control.Feedback type="invalid">{errores.cv}</Form.Control.Feedback>
          </Form.Group>
        </Col>
      </Row>
      <Button type="submit" variant="primary" disabled={enviando}>
        {enviando ? 'Enviando postulación...' : 'Enviar postulación'}
      </Button>
    </Form>
  );
}

export default FormularioPostulacion;
