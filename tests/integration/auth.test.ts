import request from 'supertest';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { users } from '../../src/db/schema.js';
import { createTestApp, createUserWithToken, PASSWORD, resetDb } from '../helpers/app.js';

describe('Autenticación', () => {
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

  const registro = { email: 'ana@test.com', name: 'Ana', password: PASSWORD };

  describe('POST /auth/register', () => {
    it('crea el usuario con 201, devuelve token y NO devuelve el hash', async () => {
      const res = await request(app.server).post('/auth/register').send(registro);
      expect(res.status).toBe(201);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({ email: 'ana@test.com', name: 'Ana', role: 'user' });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
    });

    it('guarda la contraseña como hash argon2, nunca en claro', async () => {
      await request(app.server).post('/auth/register').send(registro);
      const [row] = await app.db.select().from(users).where(eq(users.email, 'ana@test.com'));
      expect(row!.passwordHash).not.toBe(PASSWORD);
      expect(row!.passwordHash.startsWith('$argon2id$')).toBe(true);
    });

    it('ignora un intento de autoasignarse el rol admin', async () => {
      const res = await request(app.server)
        .post('/auth/register')
        .send({ ...registro, role: 'admin' });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('user');
    });

    it('409 si el email ya está registrado (sin distinguir mayúsculas)', async () => {
      await request(app.server).post('/auth/register').send(registro);
      const res = await request(app.server)
        .post('/auth/register')
        .send({ ...registro, email: 'ANA@test.com' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_TAKEN');
    });

    it('422 con formato de error coherente si los datos son inválidos', async () => {
      const res = await request(app.server)
        .post('/auth/register')
        .send({ email: 'no-es-email', name: '', password: '123' });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual([
        'email',
        'name',
        'password',
      ]);
    });

    it('400 si el JSON está mal formado', async () => {
      const res = await request(app.server)
        .post('/auth/register')
        .set('Content-Type', 'application/json')
        .send('{"email": ');
      expect(res.status).toBe(400);
      expect(res.body.error).toHaveProperty('message');
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      await request(app.server).post('/auth/register').send(registro);
    });

    it('200 con token válido si las credenciales son correctas', async () => {
      const res = await request(app.server)
        .post('/auth/login')
        .send({ email: 'ana@test.com', password: PASSWORD });
      expect(res.status).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user.email).toBe('ana@test.com');
    });

    it('401 con contraseña incorrecta', async () => {
      const res = await request(app.server)
        .post('/auth/login')
        .send({ email: 'ana@test.com', password: 'otra-contraseña' });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('401 con email inexistente (mismo mensaje que contraseña incorrecta)', async () => {
      const mala = await request(app.server)
        .post('/auth/login')
        .send({ email: 'ana@test.com', password: 'otra-contraseña' });
      const inexistente = await request(app.server)
        .post('/auth/login')
        .send({ email: 'nadie@test.com', password: PASSWORD });
      expect(inexistente.status).toBe(401);
      expect(inexistente.body).toEqual(mala.body);
    });
  });

  describe('GET /me', () => {
    it('devuelve el perfil del usuario autenticado', async () => {
      const { token } = await createUserWithToken(app, { email: 'bea@test.com', name: 'Bea' });
      const res = await request(app.server).get('/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ email: 'bea@test.com', name: 'Bea', role: 'user' });
      expect(res.body).not.toHaveProperty('passwordHash');
    });

    it('401 sin token', async () => {
      const res = await request(app.server).get('/me');
      expect(res.status).toBe(401);
    });

    it('401 con token manipulado', async () => {
      const { token } = await createUserWithToken(app, { email: 'bea@test.com' });
      const res = await request(app.server)
        .get('/me')
        .set('Authorization', `Bearer ${token.slice(0, -3)}abc`);
      expect(res.status).toBe(401);
    });

    it('401 si el usuario del token ya no existe', async () => {
      const { token } = await createUserWithToken(app, { email: 'bea@test.com' });
      await app.db.delete(users);
      const res = await request(app.server).get('/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    });
  });

  describe('Seguridad transversal', () => {
    it('devuelve 404 en JSON para rutas inexistentes', async () => {
      const res = await request(app.server).get('/no-existe');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('un fallo interno devuelve 500 sin filtrar detalles internos', async () => {
      const broken = await createTestApp();
      try {
        // Cerramos el pool a propósito para provocar un error inesperado en la consulta.
        await (broken.db as unknown as { $client: { end(): Promise<void> } }).$client.end();
        const res = await request(broken.server).get('/services');
        expect(res.status).toBe(500);
        expect(res.body).toEqual({
          error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' },
        });
      } finally {
        await broken.close().catch(() => undefined);
      }
    });

    it('incluye cabeceras de seguridad de helmet', async () => {
      const res = await request(app.server).get('/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });
  });
});

describe('Rate limiting y CORS', () => {
  it('devuelve 429 tras superar el límite en login', async () => {
    const limited = await createTestApp({ RATE_LIMIT_AUTH_MAX: '3' });
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await request(limited.server)
          .post('/auth/login')
          .send({ email: 'x@test.com', password: 'whatever' });
        statuses.push(res.status);
      }
      expect(statuses).toEqual([401, 401, 401, 429, 429]);
    } finally {
      await limited.close();
    }
  });

  it('devuelve 429 también en el registro al superar el límite', async () => {
    const limited = await createTestApp({ RATE_LIMIT_AUTH_MAX: '2' });
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 3; i++) {
        const res = await request(limited.server)
          .post('/auth/register')
          .send({ email: `rl${i}@test.com`, name: 'RL', password: 'Contraseña-123' });
        statuses.push(res.status);
      }
      expect(statuses).toEqual([201, 201, 429]);
    } finally {
      await limited.close();
    }
  });

  it('CORS: solo permite los orígenes configurados', async () => {
    const cors = await createTestApp({ CORS_ORIGIN: 'https://mi-front.com' });
    try {
      const permitido = await request(cors.server)
        .get('/health')
        .set('Origin', 'https://mi-front.com');
      expect(permitido.headers['access-control-allow-origin']).toBe('https://mi-front.com');
      const otro = await request(cors.server).get('/health').set('Origin', 'https://malo.com');
      expect(otro.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      await cors.close();
    }
  });
});
