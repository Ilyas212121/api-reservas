import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { bookings, services, users } from '../../src/db/schema.js';
import { createTestApp, resetDb } from '../helpers/app.js';

describe('Base de datos (PostgreSQL real)', () => {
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

  async function crearBase() {
    const [user] = await app.db
      .insert(users)
      .values({ email: 'a@test.com', name: 'A', passwordHash: 'x' })
      .returning();
    const [service] = await app.db
      .insert(services)
      .values({ name: 'Corte', durationMinutes: 30, price: '12.50' })
      .returning();
    return { user: user!, service: service! };
  }

  it('las migraciones crean las tablas y se puede insertar y leer', async () => {
    const { user } = await crearBase();
    expect(user.role).toBe('user');
  });

  it('rechaza dos reservas activas solapadas', async () => {
    const { user, service } = await crearBase();
    const base = { userId: user.id, serviceId: service.id };
    await app.db.insert(bookings).values({
      ...base,
      startsAt: new Date('2030-01-07T10:00:00Z'),
      endsAt: new Date('2030-01-07T10:30:00Z'),
    });
    await expect(
      app.db.insert(bookings).values({
        ...base,
        startsAt: new Date('2030-01-07T10:15:00Z'),
        endsAt: new Date('2030-01-07T10:45:00Z'),
      }),
    ).rejects.toThrow();
  });

  it('permite reservar el hueco de una reserva cancelada y reservas contiguas', async () => {
    const { user, service } = await crearBase();
    const base = { userId: user.id, serviceId: service.id };
    await app.db.insert(bookings).values({
      ...base,
      status: 'cancelled',
      startsAt: new Date('2030-01-07T10:00:00Z'),
      endsAt: new Date('2030-01-07T10:30:00Z'),
    });
    await app.db.insert(bookings).values({
      ...base,
      startsAt: new Date('2030-01-07T10:00:00Z'),
      endsAt: new Date('2030-01-07T10:30:00Z'),
    });
    await expect(
      app.db.insert(bookings).values({
        ...base,
        startsAt: new Date('2030-01-07T10:30:00Z'),
        endsAt: new Date('2030-01-07T11:00:00Z'),
      }),
    ).resolves.toBeDefined();
  });
});
