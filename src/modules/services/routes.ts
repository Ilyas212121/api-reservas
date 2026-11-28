import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponseSchema } from '../../shared/schemas.js';
import { pageSchema } from '../../shared/pagination.js';
import type { ServiceService } from './service.js';
import {
  createServiceBodySchema,
  idParamsSchema,
  listServicesQuerySchema,
  serviceSchema,
  updateServiceBodySchema,
} from './schemas.js';

export const serviceRoutes: FastifyPluginAsyncZod<{ service: ServiceService }> = async (
  app,
  opts,
) => {
  const { service } = opts;
  const tags = ['Servicios'];
  const security = [{ bearerAuth: [] }];

  app.get(
    '/services',
    {
      schema: {
        tags,
        summary: 'Listar servicios (público, paginado y filtrable)',
        querystring: listServicesQuerySchema,
        response: { 200: pageSchema(serviceSchema), 400: errorResponseSchema },
      },
    },
    async (req) => service.list(req.query),
  );

  app.get(
    '/services/:id',
    {
      schema: {
        tags,
        summary: 'Obtener un servicio (público)',
        params: idParamsSchema,
        response: { 200: serviceSchema, 400: errorResponseSchema, 404: errorResponseSchema },
      },
    },
    async (req) => service.get(req.params.id),
  );

  app.post(
    '/services',
    {
      preHandler: app.authorize('admin'),
      schema: {
        tags,
        security,
        summary: 'Crear un servicio (solo admin)',
        body: createServiceBodySchema,
        response: {
          201: serviceSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          422: errorResponseSchema,
        },
      },
    },
    async (req, reply) => reply.status(201).send(await service.create(req.body)),
  );

  app.patch(
    '/services/:id',
    {
      preHandler: app.authorize('admin'),
      schema: {
        tags,
        security,
        summary: 'Editar un servicio (solo admin)',
        params: idParamsSchema,
        body: updateServiceBodySchema,
        response: {
          200: serviceSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          422: errorResponseSchema,
        },
      },
    },
    async (req) => service.update(req.params.id, req.body),
  );

  app.delete(
    '/services/:id',
    {
      preHandler: app.authorize('admin'),
      schema: {
        tags,
        security,
        summary: 'Borrar un servicio (solo admin; 409 si tiene reservas)',
        params: idParamsSchema,
        response: {
          204: z.null().describe('Borrado'),
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (req, reply) => {
      await service.remove(req.params.id);
      return reply.status(204).send(null);
    },
  );
};
