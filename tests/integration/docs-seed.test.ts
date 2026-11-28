import SwaggerParser from '@apidevtools/swagger-parser';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { count } from 'drizzle-orm';
import { SEED_USERS, seedDatabase } from '../../src/db/seed.js';
import { services, users } from '../../src/db/schema.js';
import { createTestApp, resetDb } from '../helpers/app.js';

describe('Documentación OpenAPI', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('/docs sirve la interfaz de Swagger UI', async () => {
    const res = await request(app.server).get('/docs/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    expect(res.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
  });

  it('el JSON de OpenAPI es válido y documenta todos los endpoints', async () => {
    const res = await request(app.server).get('/docs/json');
    expect(res.status).toBe(200);
    await expect(SwaggerParser.validate(structuredClone(res.body))).resolves.toBeDefined();

    const paths = Object.keys(res.body.paths).sort();
    expect(paths).toEqual(
      [
        '/auth/login',
        '/auth/register',
        '/bookings',
        '/bookings/{id}',
        '/bookings/{id}/cancel',
        '/bookings/{id}/confirm',
        '/health',
        '/me',
        '/services',
        '/services/{id}',
      ].sort(),
    );
    expect(res.body.components.securitySchemes.bearerAuth).toBeDefined();
  });
});

describe('Seed', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDb(app);
  });

  it('es idempotente y crea un admin y un usuario que pueden iniciar sesión', async () => {
    await seedDatabase(app.db);
    await seedDatabase(app.db);
    const [u] = await app.db.select({ n: count() }).from(users);
    const [s] = await app.db.select({ n: count() }).from(services);
    expect(u!.n).toBe(2);
    expect(s!.n).toBe(4);

    for (const seed of SEED_USERS) {
      const res = await request(app.server)
        .post('/auth/login')
        .send({ email: seed.email, password: seed.password });
      expect(res.status).toBe(200);
      expect(res.body.user.role).toBe(seed.role);
    }
  });
});
