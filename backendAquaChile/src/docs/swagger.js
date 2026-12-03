import swaggerUi from 'swagger-ui-express';
import { especificacionOpenAPI } from './openapi.js';

// Publica la documentación de la API:
// - /api-docs          → Swagger UI para probar los endpoints desde el navegador
// - /api/openapi.json  → la especificación OpenAPI en JSON (para Postman u otras herramientas)
export const montarSwagger = (app) => {
  app.get('/api/openapi.json', (req, res) => res.json(especificacionOpenAPI));
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(especificacionOpenAPI, {
      customSiteTitle: 'API AquaChile — Swagger',
      swaggerOptions: { persistAuthorization: true },
    })
  );
};
