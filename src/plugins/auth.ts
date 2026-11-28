import jwt from '@fastify/jwt';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { Env } from '../config/env.js';
import { forbidden, unauthorized } from '../shared/errors.js';

export type Role = 'user' | 'admin';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; role: Role };
    user: { sub: string; role: Role };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    /** preHandler: exige token válido y, si se indican roles, que el usuario tenga uno. */
    authorize: (...roles: Role[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const authPlugin = fp(async (app: FastifyInstance, opts: { env: Env }) => {
  await app.register(jwt, {
    secret: opts.env.JWT_SECRET,
    sign: { expiresIn: opts.env.JWT_EXPIRES_IN },
  });

  app.decorate('authorize', (...roles: Role[]) => async (req: FastifyRequest) => {
    try {
      await req.jwtVerify();
    } catch {
      throw unauthorized('Token ausente, inválido o caducado');
    }
    if (roles.length > 0 && !roles.includes(req.user.role)) {
      throw forbidden();
    }
  });
});
