import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { bookings } from '../../src/db/schema.js';
import { createTestApp, createUserWithToken, resetDb } from '../helpers/app.js';

describe('Servicios', () => {
  let app: FastifyInstance;
  let adminToken: string;
  let userToken: string;
  let userId: string;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDb(app);
    adminToken = (await createUserWithToken(app, { email: 'admin@test.com', role: 'admin' })).token;
    const u = await createUserWithToken(app, { email: 'user@test.com' });
    userToken = u.token;
    userId = u.user.id;
  });

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const corte = { name: 'Corte', durationMinutes: 30, price: 12.5 };

  async function crear(body: object = corte) {
    const res = await request(app.server).post('/services').set(auth(adminToken)).send(body);
    return res.body as { id: string };
  }

  it('el admin crea un servicio (201) con precio numérico', async () => {
    const res = await request(app.server).post('/services').set(auth(adminToken)).send(corte);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'Corte',
      durationMinutes: 30,
      price: 12.5,
      active: true,
    });
  });

  it('un usuario normal recibe 403 y sin token 401 al crear', async () => {
    const user = await request(app.server).post('/services').set(auth(userToken)).send(corte);
    expect(user.status).toBe(403);
    const anon = await request(app.server).post('/services').send(corte);
    expect(anon.status).toBe(401);
  });

  it('422 con datos inválidos (duración 0, precio negativo o con 3 decimales)', async () => {
    for (const bad of [
      { ...corte, durationMinutes: 0 },
      { ...corte, price: -1 },
      { ...corte, price: 1.234 },
      { name: '', durationMinutes: 30, price: 5 },
    ]) {
      const res = await request(app.server).post('/services').set(auth(adminToken)).send(bad);
      expect(res.status).toBe(422);
    }
  });

  it('cualquiera (sin token) puede listar y obtener servicios', async () => {
    const { id } = await crear();
    const list = await request(app.server).get('/services');
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    const one = await request(app.server).get(`/services/${id}`);
    expect(one.status).toBe(200);
    expect(one.body.name).toBe('Corte');
  });

  it('pagina y filtra por activo y por nombre', async () => {
    for (let i = 1; i <= 5; i++) {
      await crear({ name: `Servicio ${i}`, durationMinutes: 30, price: 10, active: i !== 2 });
    }
    await crear({ name: 'Barba 100%', durationMinutes: 20, price: 8 });

    const p1 = await request(app.server).get('/services?page=1&pageSize=2');
    expect(p1.body.data).toHaveLength(2);
    expect(p1.body.meta).toEqual({ page: 1, pageSize: 2, total: 6, totalPages: 3 });
    const p3 = await request(app.server).get('/services?page=3&pageSize=2');
    expect(p3.body.data).toHaveLength(2);

    const inactivos = await request(app.server).get('/services?active=false');
    expect(inactivos.body.meta.total).toBe(1);
    expect(inactivos.body.data[0].name).toBe('Servicio 2');

    const busqueda = await request(app.server).get('/services?search=barba');
    expect(busqueda.body.data.map((s: { name: string }) => s.name)).toEqual(['Barba 100%']);
    // El carácter % se trata como texto literal, no como comodín.
    const comodin = await request(app.server).get('/services?search=%25');
    expect(comodin.body.meta.total).toBe(1);
  });

  it('400 si la paginación es inválida', async () => {
    const res = await request(app.server).get('/services?page=0');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('404 si el servicio no existe y 400 si el id no es un UUID', async () => {
    const nf = await request(app.server).get('/services/3f1c1c1e-8a53-4c7e-9a52-8f3b6c1f0a11');
    expect(nf.status).toBe(404);
    const bad = await request(app.server).get('/services/abc');
    expect(bad.status).toBe(400);
  });

  it('el admin edita parcialmente; el usuario recibe 403', async () => {
    const { id } = await crear();
    const ok = await request(app.server)
      .patch(`/services/${id}`)
      .set(auth(adminToken))
      .send({ price: 15, active: false });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ name: 'Corte', price: 15, active: false });

    const no = await request(app.server)
      .patch(`/services/${id}`)
      .set(auth(userToken))
      .send({ price: 1 });
    expect(no.status).toBe(403);

    const vacio = await request(app.server).patch(`/services/${id}`).set(auth(adminToken)).send({});
    expect(vacio.status).toBe(422);
  });

  it('un PATCH parcial no reactiva por error un servicio inactivo', async () => {
    const { id } = await crear({ ...corte, active: false });
    const res = await request(app.server)
      .patch(`/services/${id}`)
      .set(auth(adminToken))
      .send({ price: 20 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ price: 20, active: false });
  });

  it('el admin borra (204) y luego da 404; el usuario recibe 403', async () => {
    const { id } = await crear();
    const no = await request(app.server).delete(`/services/${id}`).set(auth(userToken));
    expect(no.status).toBe(403);
    const ok = await request(app.server).delete(`/services/${id}`).set(auth(adminToken));
    expect(ok.status).toBe(204);
    const again = await request(app.server).delete(`/services/${id}`).set(auth(adminToken));
    expect(again.status).toBe(404);
  });

  it('409 al borrar un servicio con reservas asociadas', async () => {
    const { id } = await crear();
    await app.db.insert(bookings).values({
      userId,
      serviceId: id,
      startsAt: new Date('2030-01-07T10:00:00Z'),
      endsAt: new Date('2030-01-07T10:30:00Z'),
    });
    const res = await request(app.server).delete(`/services/${id}`).set(auth(adminToken));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SERVICE_IN_USE');
  });
});
