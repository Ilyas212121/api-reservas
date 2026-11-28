import Fastify, { type FastifyInstance } from 'fastify';
import type { Env } from './config/env.js';

export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({ logger: env.LOG_LEVEL === 'silent' ? false : { level: env.LOG_LEVEL } });

  app.get('/health', async () => ({ status: 'ok' }));

  return app;
}
