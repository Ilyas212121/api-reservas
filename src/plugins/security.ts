import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import type { Env } from '../config/env.js';
import { AppError } from '../shared/errors.js';

export function parseCorsOrigin(value: string): boolean | string[] {
  const v = value.trim();
  if (v === '') return false;
  if (v === '*') return true;
  return v
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export const securityPlugin = fp(async (app: FastifyInstance, opts: { env: Env }) => {
  await app.register(helmet);
  await app.register(cors, { origin: parseCorsOrigin(opts.env.CORS_ORIGIN) });
  // global:false -> solo se aplica en las rutas que lo piden (login y registro).
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () =>
      new AppError(429, 'TOO_MANY_REQUESTS', 'Demasiadas peticiones, inténtalo más tarde'),
  });
});
