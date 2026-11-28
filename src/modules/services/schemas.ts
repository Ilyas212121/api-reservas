import { z } from 'zod';
import { paginationQuerySchema } from '../../shared/pagination.js';

const price = z
  .number()
  .min(0)
  .max(100000)
  .refine((v) => Math.round(v * 100) / 100 === v, 'máximo 2 decimales');

export const serviceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  durationMinutes: z.number().int(),
  price: z.number(),
  active: z.boolean(),
});
export type ServiceDto = z.infer<typeof serviceSchema>;

const serviceFields = z.object({
  name: z.string().trim().min(1).max(100),
  durationMinutes: z.number().int().min(5).max(480),
  price,
  active: z.boolean(),
});

export const createServiceBodySchema = serviceFields.extend({ active: z.boolean().default(true) });
export type CreateServiceInput = z.infer<typeof createServiceBodySchema>;

// Se parte de los campos SIN valores por defecto: un PATCH no debe reactivar un servicio por omisión.
export const updateServiceBodySchema = serviceFields
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'indica al menos un campo');
export type UpdateServiceInput = z.infer<typeof updateServiceBodySchema>;

export const listServicesQuerySchema = paginationQuerySchema.extend({
  active: z.stringbool().optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
export type ListServicesQuery = z.infer<typeof listServicesQuerySchema>;

export const idParamsSchema = z.object({ id: z.uuid() });
