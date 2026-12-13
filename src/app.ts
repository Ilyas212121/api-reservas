import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import { z } from 'zod';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { Env } from './config/env.js';
import { createDb } from './db/client.js';
import { authPlugin } from './plugins/auth.js';
import { errorHandlerPlugin } from './plugins/error-handler.js';
import { securityPlugin } from './plugins/security.js';
import { swaggerPlugin } from './plugins/swagger.js';
import { authRoutes } from './modules/auth/routes.js';
import { createAuthService } from './modules/auth/service.js';
import { createUserRepository } from './modules/users/repository.js';
import { createServiceRepository } from './modules/services/repository.js';
import { serviceRoutes } from './modules/services/routes.js';
import { createServiceService } from './modules/services/service.js';
import { createBookingRepository } from './modules/bookings/repository.js';
import { bookingRoutes } from './modules/bookings/routes.js';
import { createBookingService } from './modules/bookings/service.js';
import { getBusinessHours } from './config/business-hours.js';
import { userRoutes } from './modules/users/routes.js';
import { createUserService } from './modules/users/service.js';

declare module 'fastify' {
  interface FastifyInstance {
    db: ReturnType<typeof createDb>['db'];
  }
}

export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    logger: env.LOG_LEVEL === 'silent' ? false : { level: env.LOG_LEVEL },
    trustProxy: env.TRUST_PROXY,
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const { db, pool } = createDb(env.DATABASE_URL);
  app.decorate('db', db);
  app.addHook('onClose', async () => {
    await pool.end();
  });

  await app.register(errorHandlerPlugin);
  await app.register(securityPlugin, { env });
  await app.register(swaggerPlugin); // antes de las rutas, para que las documente
  await app.register(authPlugin, { env });

  // Composición: repositorio -> servicio -> rutas.
  const userRepository = createUserRepository(db);
  await app.register(authRoutes, { service: createAuthService(userRepository), env });
  await app.register(userRoutes, { service: createUserService(userRepository) });

  const serviceRepository = createServiceRepository(db);
  await app.register(serviceRoutes, { service: createServiceService(serviceRepository) });
  await app.register(bookingRoutes, {
    service: createBookingService({
      bookings: createBookingRepository(db),
      services: serviceRepository,
      hours: getBusinessHours(env),
      now: () => new Date(),
    }),
  });

  // Con la web compilada, la raíz la muestra; si no, lleva a la documentación.
  if (env.WEB_DIR && existsSync(path.join(env.WEB_DIR, 'index.html'))) {
    await app.register(fastifyStatic, { root: path.resolve(env.WEB_DIR) });
  } else {
    app.get('/', { schema: { hide: true } }, async (_req, reply) => reply.redirect('/docs'));
  }

  app.get(
    '/health',
    {
      schema: {
        tags: ['Sistema'],
        summary: 'Comprobación de estado',
        response: { 200: z.object({ status: z.string() }) },
      },
    },
    async () => ({ status: 'ok' }),
  );

  return app;
}
