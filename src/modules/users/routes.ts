import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { errorResponseSchema } from '../../shared/schemas.js';
import type { UserService } from './service.js';
import { publicUserSchema } from './schemas.js';

export const userRoutes: FastifyPluginAsyncZod<{ service: UserService }> = async (app, opts) => {
  app.get(
    '/me',
    {
      preHandler: app.authorize(),
      schema: {
        tags: ['Usuarios'],
        summary: 'Perfil del usuario autenticado',
        security: [{ bearerAuth: [] }],
        response: { 200: publicUserSchema, 401: errorResponseSchema },
      },
    },
    async (req) => opts.service.getProfile(req.user.sub),
  );
};
