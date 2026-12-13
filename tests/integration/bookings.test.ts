import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { services } from '../../src/db/schema.js';
import { createTestApp, createUserWithToken, resetDb } from '../helpers/app.js';

// Fechas de 2030 (lunes 7 de enero, horario de invierno UTC+1, negocio abierto 09:00-20:00 Madrid).
const LUNES_10 = '2030-01-07T10:00:00+01:00';
const LUNES_1030 = '2030-01-07T10:30:00+01:00';
const LUNES_11 = '2030-01-07T11:00:00+01:00';
const MARTES_10 = '2030-01-08T10:00:00+01:00';

describe('Reservas', () => {
  let app: FastifyInstance;
  let admin: { token: string; id: string };
  let ana: { token: string; id: string };
  let beto: { token: string; id: string };
  let serviceId: string;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDb(app);
    const a = await createUserWithToken(app, { email: 'admin@test.com', role: 'admin' });
    const b = await createUserWithToken(app, { email: 'ana@test.com', name: 'Ana' });
    const c = await createUserWithToken(app, { email: 'beto@test.com', name: 'Beto' });
    admin = { token: a.token, id: a.user.id };
    ana = { token: b.token, id: b.user.id };
    beto = { token: c.token, id: c.user.id };
    const [s] = await app.db
      .insert(services)
      .values({ name: 'Corte', durationMinutes: 30, price: '12.00' })
      .returning();
    serviceId = s!.id;
  });

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const reservar = (token: string, startsAt: string, sid?: string) =>
    request(app.server)
      .post('/bookings')
      .set(auth(token))
      .send({ serviceId: sid ?? serviceId, startsAt });

  describe('flujo completo', () => {
    it('crear -> listar -> admin confirma -> usuario cancela -> el hueco se libera', async () => {
      // 1. El usuario crea la reserva
      const created = await reservar(ana.token, LUNES_10);
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({
        userId: ana.id,
        serviceId,
        status: 'pending',
        startsAt: '2030-01-07T09:00:00.000Z',
        endsAt: '2030-01-07T09:30:00.000Z',
      });
      const id = created.body.id as string;

      // 2. La ve en su listado y por id
      const mine = await request(app.server).get('/bookings').set(auth(ana.token));
      expect(mine.status).toBe(200);
      expect(mine.body.data.map((b: { id: string }) => b.id)).toEqual([id]);
      const one = await request(app.server).get(`/bookings/${id}`).set(auth(ana.token));
      expect(one.status).toBe(200);

      // 3. El admin la ve y la confirma
      const all = await request(app.server).get('/bookings').set(auth(admin.token));
      expect(all.body.meta.total).toBe(1);
      const confirmed = await request(app.server)
        .post(`/bookings/${id}/confirm`)
        .set(auth(admin.token));
      expect(confirmed.status).toBe(200);
      expect(confirmed.body.status).toBe('confirmed');

      // 4. El hueco sigue ocupado para otros mientras esté confirmada
      expect((await reservar(beto.token, LUNES_10)).status).toBe(409);

      // 5. El usuario la cancela
      const cancelled = await request(app.server)
        .post(`/bookings/${id}/cancel`)
        .set(auth(ana.token));
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.status).toBe('cancelled');

      // 6. El hueco queda libre y otro usuario puede reservarlo
      expect((await reservar(beto.token, LUNES_10)).status).toBe(201);
    });
  });

  describe('reglas de negocio', () => {
    it('409 SLOT_TAKEN si se solapa con otra reserva', async () => {
      await reservar(ana.token, LUNES_10);
      const res = await reservar(beto.token, '2030-01-07T10:15:00+01:00');
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('SLOT_TAKEN');
    });

    it('permite reservas contiguas', async () => {
      expect((await reservar(ana.token, LUNES_10)).status).toBe(201);
      expect((await reservar(beto.token, LUNES_1030)).status).toBe(201);
    });

    it('dos peticiones simultáneas al mismo hueco: una gana (201) y la otra recibe 409', async () => {
      const [r1, r2] = await Promise.all([
        reservar(ana.token, LUNES_11),
        reservar(beto.token, LUNES_11),
      ]);
      expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    });

    it('422 BOOKING_IN_PAST al reservar en el pasado', async () => {
      const res = await reservar(ana.token, '2020-01-06T10:00:00+01:00');
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('BOOKING_IN_PAST');
    });

    it('422 OUTSIDE_BUSINESS_HOURS: antes de abrir, tras cerrar y en domingo', async () => {
      for (const startsAt of [
        '2030-01-07T08:00:00+01:00', // antes de abrir
        '2030-01-07T19:45:00+01:00', // acabaría a las 20:15
        '2030-01-06T10:00:00+01:00', // domingo
      ]) {
        const res = await reservar(ana.token, startsAt);
        expect(res.status).toBe(422);
        expect(res.body.error.code).toBe('OUTSIDE_BUSINESS_HOURS');
      }
    });

    it('el horario laboral es configurable por entorno', async () => {
      const tardes = await createTestApp({ BUSINESS_OPEN: '16:00', BUSINESS_CLOSE: '21:00' });
      try {
        const login = await request(tardes.server)
          .post('/auth/login')
          .send({ email: 'ana@test.com', password: 'Contraseña-123' });
        const t = login.body.token as string;
        const manana = await request(tardes.server)
          .post('/bookings')
          .set(auth(t))
          .send({ serviceId, startsAt: LUNES_10 });
        expect(manana.status).toBe(422);
        const tarde = await request(tardes.server)
          .post('/bookings')
          .set(auth(t))
          .send({ serviceId, startsAt: '2030-01-07T17:00:00+01:00' });
        expect(tarde.status).toBe(201);
      } finally {
        await tardes.close();
      }
    });

    it('404 con servicio inexistente y 422 con servicio inactivo', async () => {
      const nf = await reservar(ana.token, LUNES_10, '3f1c1c1e-8a53-4c7e-9a52-8f3b6c1f0a11');
      expect(nf.status).toBe(404);
      await app.db.update(services).set({ active: false });
      const inactivo = await reservar(ana.token, LUNES_10);
      expect(inactivo.status).toBe(422);
      expect(inactivo.body.error.code).toBe('SERVICE_INACTIVE');
    });

    it('422 con fecha mal formada y 401 sin token', async () => {
      const mala = await reservar(ana.token, 'mañana por la tarde');
      expect(mala.status).toBe(422);
      const anon = await request(app.server)
        .post('/bookings')
        .send({ serviceId, startsAt: LUNES_10 });
      expect(anon.status).toBe(401);
    });

    it('no se puede cancelar dos veces ni confirmar una cancelada (409)', async () => {
      const { body } = await reservar(ana.token, LUNES_10);
      await request(app.server).post(`/bookings/${body.id}/cancel`).set(auth(ana.token));
      const again = await request(app.server)
        .post(`/bookings/${body.id}/cancel`)
        .set(auth(ana.token));
      expect(again.status).toBe(409);
      const confirm = await request(app.server)
        .post(`/bookings/${body.id}/confirm`)
        .set(auth(admin.token));
      expect(confirm.status).toBe(409);
      expect(confirm.body.error.code).toBe('INVALID_STATUS_TRANSITION');
    });
  });

  describe('aislamiento entre usuarios y permisos por rol', () => {
    it('un usuario no ve en su listado las reservas de otro', async () => {
      await reservar(ana.token, LUNES_10);
      await reservar(beto.token, LUNES_11);
      const res = await request(app.server).get('/bookings').set(auth(beto.token));
      expect(res.body.meta.total).toBe(1);
      expect(res.body.data[0].userId).toBe(beto.id);
    });

    it('un usuario no puede espiar a otro con el filtro userId', async () => {
      await reservar(ana.token, LUNES_10);
      const res = await request(app.server).get(`/bookings?userId=${ana.id}`).set(auth(beto.token));
      expect(res.status).toBe(200);
      expect(res.body.meta.total).toBe(0);
    });

    it('un usuario no puede ver una reserva ajena (404, no revela que existe)', async () => {
      const { body } = await reservar(ana.token, LUNES_10);
      const res = await request(app.server).get(`/bookings/${body.id}`).set(auth(beto.token));
      expect(res.status).toBe(404);
    });

    it('un usuario no puede cancelar una reserva ajena y esta sigue intacta', async () => {
      const { body } = await reservar(ana.token, LUNES_10);
      const res = await request(app.server)
        .post(`/bookings/${body.id}/cancel`)
        .set(auth(beto.token));
      expect(res.status).toBe(404);
      const check = await request(app.server).get(`/bookings/${body.id}`).set(auth(ana.token));
      expect(check.body.status).toBe('pending');
    });

    it('un usuario normal no puede confirmar, ni siquiera la suya (403)', async () => {
      const { body } = await reservar(ana.token, LUNES_10);
      const res = await request(app.server)
        .post(`/bookings/${body.id}/confirm`)
        .set(auth(ana.token));
      expect(res.status).toBe(403);
    });

    it('el admin puede ver y cancelar la reserva de cualquiera', async () => {
      const { body } = await reservar(ana.token, LUNES_10);
      const ver = await request(app.server).get(`/bookings/${body.id}`).set(auth(admin.token));
      expect(ver.status).toBe(200);
      const cancel = await request(app.server)
        .post(`/bookings/${body.id}/cancel`)
        .set(auth(admin.token));
      expect(cancel.body.status).toBe('cancelled');
    });

    it('todas las rutas de reservas exigen autenticación (401)', async () => {
      const id = '3f1c1c1e-8a53-4c7e-9a52-8f3b6c1f0a11';
      for (const res of await Promise.all([
        request(app.server).get('/bookings'),
        request(app.server).get(`/bookings/${id}`),
        request(app.server).post(`/bookings/${id}/cancel`),
        request(app.server).post(`/bookings/${id}/confirm`),
      ])) {
        expect(res.status).toBe(401);
      }
    });
  });

  describe('listado: filtros y paginación', () => {
    beforeEach(async () => {
      await reservar(ana.token, LUNES_10);
      await reservar(beto.token, LUNES_11);
      const m = await reservar(ana.token, MARTES_10);
      await request(app.server).post(`/bookings/${m.body.id}/cancel`).set(auth(ana.token));
    });

    it('el admin filtra por estado', async () => {
      const res = await request(app.server)
        .get('/bookings?status=cancelled')
        .set(auth(admin.token));
      expect(res.body.meta.total).toBe(1);
      expect(res.body.data[0].status).toBe('cancelled');
    });

    it('el admin filtra por fecha (día local del negocio)', async () => {
      const lunes = await request(app.server)
        .get('/bookings?date=2030-01-07')
        .set(auth(admin.token));
      expect(lunes.body.meta.total).toBe(2);
      const martes = await request(app.server)
        .get('/bookings?date=2030-01-08')
        .set(auth(admin.token));
      expect(martes.body.meta.total).toBe(1);
      const vacio = await request(app.server)
        .get('/bookings?date=2030-02-01')
        .set(auth(admin.token));
      expect(vacio.body.meta.total).toBe(0);
    });

    it('combina filtros y el admin filtra por usuario', async () => {
      const res = await request(app.server)
        .get(`/bookings?userId=${ana.id}&status=pending`)
        .set(auth(admin.token));
      expect(res.body.meta.total).toBe(1);
    });

    it('pagina con page y pageSize', async () => {
      const p1 = await request(app.server)
        .get('/bookings?pageSize=2&page=1')
        .set(auth(admin.token));
      expect(p1.body.data).toHaveLength(2);
      expect(p1.body.meta).toEqual({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
      const p2 = await request(app.server)
        .get('/bookings?pageSize=2&page=2')
        .set(auth(admin.token));
      expect(p2.body.data).toHaveLength(1);
    });

    it('400 con filtros mal formados', async () => {
      for (const q of ['status=raro', 'date=hoy', 'userId=abc', 'pageSize=500']) {
        const res = await request(app.server).get(`/bookings?${q}`).set(auth(admin.token));
        expect(res.status).toBe(400);
      }
    });
  });
});

describe('Huecos libres y nombres de cliente', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('el hueco reservado deja de ofrecerse y solo el admin ve el nombre', async () => {
    await resetDb(app);
    const admin = await createUserWithToken(app, { email: 'admin@test.com', role: 'admin' });
    const ana = await createUserWithToken(app, { email: 'ana@test.com', name: 'Ana' });
    const [s] = await app.db
      .insert(services)
      .values({ name: 'Corte', durationMinutes: 30, price: '12.00' })
      .returning();
    const huecos = () =>
      request(app.server).get(`/availability?serviceId=${s!.id}&date=2030-01-07`);

    expect((await huecos()).body.slots).toContain('2030-01-07T09:00:00.000Z');
    await request(app.server)
      .post('/bookings')
      .set({ Authorization: `Bearer ${ana.token}` })
      .send({ serviceId: s!.id, startsAt: LUNES_10 });
    expect((await huecos()).body.slots).not.toContain('2030-01-07T09:00:00.000Z');

    const lista = (token: string) =>
      request(app.server)
        .get('/bookings')
        .set({ Authorization: `Bearer ${token}` });
    expect((await lista(admin.token)).body.data[0].userName).toBe('Ana');
    expect((await lista(ana.token)).body.data[0].userName).toBeUndefined();
  });
});
