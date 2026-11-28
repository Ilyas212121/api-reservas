import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Env } from '../../config/env.js';
import { errorResponseSchema } from '../../shared/schemas.js';
import { authResponseSchema, loginBodySchema, registerBodySchema } from './schemas.js';
import type { AuthService } from './service.js';

export const authRoutes: FastifyPluginAsyncZod<{ service: AuthService; env: Env }> = async (
  app,
  opts,
) => {
  const rateLimit = {
    max: opts.env.RATE_LIMIT_AUTH_MAX,
    timeWindow: opts.env.RATE_LIMIT_AUTH_WINDOW_SECONDS * 1000,
  };

  app.post(
    '/auth/register',
    {
      config: { rateLimit },
      schema: {
        tags: ['Autenticación'],
        summary: 'Registrar un usuario nuevo (rol user)',
        body: registerBodySchema,
        response: {
          201: authResponseSchema,
          409: errorResponseSchema,
          422: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
    },
    async (req, reply) => {
      const user = await opts.service.register(req.body);
      const token = app.jwt.sign({ sub: user.id, role: user.role });
      return reply.status(201).send({ token, user });
    },
  );

  app.post(
    '/auth/login',
    {
      config: { rateLimit },
      schema: {
        tags: ['Autenticación'],
        summary: 'Iniciar sesión y obtener un token JWT',
        body: loginBodySchema,
        response: {
          200: authResponseSchema,
          401: errorResponseSchema,
          422: errorResponseSchema,
          429: errorResponseSchema,
        },
      },
    },
    async (req) => {
      const user = await opts.service.login(req.body);
      const token = app.jwt.sign({ sub: user.id, role: user.role });
      return { token, user };
    },
  );
};
