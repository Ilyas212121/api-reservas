import { z } from 'zod';

/** Esquema del formato de error común (se usa en la documentación OpenAPI). */
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
