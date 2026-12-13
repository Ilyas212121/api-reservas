import { z } from 'zod';
import { paginationQuerySchema } from '../../shared/pagination.js';

export const bookingStatusSchema = z.enum(['pending', 'confirmed', 'cancelled']);

export const bookingSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  serviceId: z.uuid(),
  startsAt: z.date(),
  endsAt: z.date(),
  status: bookingStatusSchema,
  createdAt: z.date(),
  userName: z.string().optional(),
});
export type BookingDto = z.infer<typeof bookingSchema>;

export const createBookingBodySchema = z.object({
  serviceId: z.uuid(),
  // ISO 8601 con zona/offset, p. ej. 2030-01-07T10:00:00+01:00 o 2030-01-07T09:00:00Z
  startsAt: z.iso.datetime({ offset: true }),
});
export type CreateBookingInput = z.infer<typeof createBookingBodySchema>;

export const listBookingsQuerySchema = paginationQuerySchema.extend({
  status: bookingStatusSchema.optional(),
  // Día local del negocio, formato YYYY-MM-DD
  date: z.iso.date().optional(),
  // Solo lo usa el admin; para un usuario normal se ignora (siempre ve solo las suyas)
  userId: z.uuid().optional(),
});
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;

export const bookingIdParamsSchema = z.object({ id: z.uuid() });

export const availabilityQuerySchema = z.object({ serviceId: z.uuid(), date: z.iso.date() });
export const availabilitySchema = z.object({ date: z.string(), slots: z.array(z.date()) });
