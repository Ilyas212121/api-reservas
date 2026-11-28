import Fastify, { type FastifyInstance } from 'fastify';
import type { Env } from './config/env.js';
import { createDb, type Database } from './db/client.js';

declare module 'fastify' {
  interface FastifyInstance {
    db: Database;
  }
}

export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({ logger: env.LOG_LEVEL === 'silent' ? false : { level: env.LOG_LEVEL } });

  const { db, pool } = createDb(env.DATABASE_URL);
  app.decorate('db', db);
  app.addHook('onClose', async () => {
    await pool.end();
  });

  app.get('/health', async () => ({ status: 'ok' }));

  return app;
}
