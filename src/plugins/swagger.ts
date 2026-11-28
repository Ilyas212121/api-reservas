import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';

/** Documentación OpenAPI 3 generada a partir de los MISMOS esquemas Zod que validan las peticiones. */
export const swaggerPlugin = fp(async (app: FastifyInstance) => {
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'API de reservas',
        description:
          'API REST de reservas de citas con registro, login (JWT) y roles user/admin. ' +
          'Pulsa «Authorize» e introduce el token que devuelve /auth/login.',
        version: '1.0.0',
      },
      components: {
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      },
    },
    transform: jsonSchemaTransform,
  });
  // staticCSP: Swagger UI aplica su propia política CSP en /docs (sin debilitar la del resto de la API).
  await app.register(swaggerUi, {
    routePrefix: '/docs',
    staticCSP: true,
    // Sin "upgrade-insecure-requests": si no, algunos navegadores intentan cargar los recursos de
    // /docs por https al probar en local con http://localhost y la interfaz no carga.
    transformStaticCSP: (header) => header.replace(/\s*upgrade-insecure-requests;?/, ''),
  });
});
