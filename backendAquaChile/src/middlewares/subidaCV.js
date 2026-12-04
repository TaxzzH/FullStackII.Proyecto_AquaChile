import multer from 'multer';

const tiposPermitidos = new Map([
  ['application/pdf', '.pdf'],
  ['application/msword', '.doc'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
]);

const subirArchivo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, archivo, callback) => {
    const extension = tiposPermitidos.get(archivo.mimetype);
    if (!extension || !archivo.originalname.toLowerCase().endsWith(extension)) {
      callback(new Error('El CV debe ser un archivo PDF, DOC o DOCX.'));
      return;
    }
    callback(null, true);
  },
}).single('cv');

export const procesarCV = (req, res, next) => {
  subirArchivo(req, res, (error) => {
    if (!error) return next();

    const mensaje = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
      ? 'El CV no puede superar los 5 MB.'
      : error.message;
    return res.status(400).json({ error: mensaje || 'No se pudo procesar el archivo CV.' });
  });
};

export const validarContenidoCV = (archivo) => {
  if (!archivo?.buffer) return false;

  if (archivo.mimetype === 'application/pdf') {
    return archivo.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }

  if (archivo.mimetype === 'application/msword') {
    return archivo.buffer.subarray(0, 8).equals(Buffer.from('D0CF11E0A1B11AE1', 'hex'));
  }

  if (archivo.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return archivo.buffer.subarray(0, 4).equals(Buffer.from('504B0304', 'hex'));
  }

  return false;
};
