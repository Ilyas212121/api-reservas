import { z } from 'zod';
import { publicUserSchema } from '../users/schemas.js';

export const registerBodySchema = z.object({
  email: z.email().max(254),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8, 'mínimo 8 caracteres').max(128),
});
export type RegisterInput = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginBodySchema>;

export const authResponseSchema = z.object({
  token: z.string(),
  user: publicUserSchema,
});
