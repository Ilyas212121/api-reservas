import type { FastifyInstance } from 'fastify';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { buildApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import { hashPassword } from '../../src/modules/auth/password.js';
import { users } from '../../src/db/schema.js';

export async function createTestApp(
  overrides: Record<string, string> = {},
): Promise<FastifyInstance> {
  const app = await buildApp(
    loadEnv({
      ...process.env,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      RATE_LIMIT_AUTH_MAX: '1000',
      ...overrides,
    }),
  );
  await app.ready();
  return app;
}

/** Vacía todas las tablas entre tests. */
export async function resetDb(app: FastifyInstance): Promise<void> {
  await app.db.execute(sql`TRUNCATE TABLE bookings, services, users RESTART IDENTITY CASCADE`);
}

export const PASSWORD = 'Contraseña-123';

/** Crea un usuario directamente en la BD y devuelve su token por la ruta real de login. */
export async function createUserWithToken(
  app: FastifyInstance,
  opts: { email: string; role?: 'user' | 'admin'; name?: string },
) {
  const [user] = await app.db
    .insert(users)
    .values({
      email: opts.email,
      name: opts.name ?? 'Usuario Test',
      passwordHash: await hashPassword(PASSWORD),
      role: opts.role ?? 'user',
    })
    .returning();
  const res = await request(app.server)
    .post('/auth/login')
    .send({ email: opts.email, password: PASSWORD });
  return { user: user!, token: res.body.token as string };
}
