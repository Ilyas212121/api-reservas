import type { FastifyInstance } from 'fastify';
import { sql } from 'drizzle-orm';
import { buildApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';

export async function createTestApp(): Promise<FastifyInstance> {
  const app = await buildApp(loadEnv({ ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'silent' }));
  await app.ready();
  return app;
}

/** Vacía todas las tablas entre tests. */
export async function resetDb(app: FastifyInstance): Promise<void> {
  await app.db.execute(sql`TRUNCATE TABLE bookings, services, users RESTART IDENTITY CASCADE`);
}
