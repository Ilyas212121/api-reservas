import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { pageSchema } from '../../shared/pagination.js';
import { errorResponseSchema } from '../../shared/schemas.js';
import type { BookingService } from './service.js';
import {
  availabilityQuerySchema,
  availabilitySchema,
  bookingIdParamsSchema,
  bookingSchema,
  createBookingBodySchema,
  listBookingsQuerySchema,
} from './schemas.js';

export const bookingRoutes: FastifyPluginAsyncZod<{ service: BookingService }> = async (
  app,
  opts,
) => {
  const { service } = opts;
  const tags = ['Reservas'];
  const security = [{ bearerAuth: [] }];
  const actor = (req: { user: { sub: string; role: 'user' | 'admin' } }) => ({
    id: req.user.sub,
    role: req.user.role,
  });
  const errors = {
    400: errorResponseSchema,
    401: errorResponseSchema,
    404: errorResponseSchema,
  };

  app.get(
    '/availability',
    {
      schema: {
        tags,
        summary: 'Horas libres de un día para un servicio (público)',
        querystring: availabilityQuerySchema,
        response: {
          200: availabilitySchema,
          400: errorResponseSchema,
          404: errorResponseSchema,
          422: errorResponseSchema,
        },
      },
    },
    async (req) => service.availability(req.query.serviceId, req.query.date),
  );

  app.post(
    '/bookings',
    {
      preHandler: app.authorize(),
      schema: {
        tags,
        security,
        summary: 'Crear una reserva para el usuario autenticado',
        body: createBookingBodySchema,
        response: {
          201: bookingSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          422: errorResponseSchema,
        },
      },
    },
    async (req, reply) => reply.status(201).send(await service.create(actor(req), req.body)),
  );

  app.get(
    '/bookings',
    {
      preHandler: app.authorize(),
      schema: {
        tags,
        security,
        summary: 'Listar reservas (usuario: solo las suyas; admin: todas, con filtros)',
        querystring: listBookingsQuerySchema,
        response: {
          200: pageSchema(bookingSchema),
          400: errorResponseSchema,
          401: errorResponseSchema,
        },
      },
    },
    async (req) => service.list(actor(req), req.query),
  );

  app.get(
    '/bookings/:id',
    {
      preHandler: app.authorize(),
      schema: {
        tags,
        security,
        summary: 'Ver una reserva (dueño o admin; si no, 404)',
        params: bookingIdParamsSchema,
        response: { 200: bookingSchema, ...errors },
      },
    },
    async (req) => service.get(actor(req), req.params.id),
  );

  app.post(
    '/bookings/:id/cancel',
    {
      preHandler: app.authorize(),
      schema: {
        tags,
        security,
        summary: 'Cancelar una reserva (dueño o admin)',
        params: bookingIdParamsSchema,
        response: { 200: bookingSchema, ...errors, 409: errorResponseSchema },
      },
    },
    async (req) => service.cancel(actor(req), req.params.id),
  );

  app.post(
    '/bookings/:id/confirm',
    {
      preHandler: app.authorize('admin'),
      schema: {
        tags,
        security,
        summary: 'Confirmar una reserva pendiente (solo admin)',
        params: bookingIdParamsSchema,
        response: {
          200: bookingSchema,
          ...errors,
          403: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (req) => service.confirm(actor(req), req.params.id),
  );
};
