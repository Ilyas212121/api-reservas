import { z } from 'zod';

/** Representación pública de un usuario: nunca incluye el hash de la contraseña. */
export const publicUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: z.enum(['user', 'admin']),
  createdAt: z.date(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export function toPublicUser(row: {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  createdAt: Date;
}): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.createdAt,
  };
}
