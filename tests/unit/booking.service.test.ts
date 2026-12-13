import { describe, expect, it } from 'vitest';
import type { BusinessHours } from '../../src/config/business-hours.js';
import type { BookingRepository, BookingRow } from '../../src/modules/bookings/repository.js';
import { createBookingService } from '../../src/modules/bookings/service.js';
import { overlaps } from '../../src/modules/bookings/rules.js';

const hours: BusinessHours = {
  openMinutes: 540,
  closeMinutes: 1200,
  days: [1, 2, 3, 4, 5, 6],
  timeZone: 'Europe/Madrid',
};
const NOW = new Date('2030-01-01T00:00:00Z');
const user = { id: 'u1', role: 'user' as const };
const user2 = { id: 'u2', role: 'user' as const };
const admin = { id: 'a1', role: 'admin' as const };

function setup(serviceOverrides: Partial<{ active: boolean; durationMinutes: number }> = {}) {
  const rows: BookingRow[] = [];
  const bookings: BookingRepository = {
    async create(data) {
      const row: BookingRow = {
        id: crypto.randomUUID(),
        status: 'pending',
        createdAt: NOW,
        ...data,
      };
      rows.push(row);
      return row;
    },
    async findById(id) {
      return rows.find((r) => r.id === id);
    },
    async findOverlapping(start, end) {
      return rows.find(
        (r) => r.status !== 'cancelled' && overlaps(start, end, r.startsAt, r.endsAt),
      );
    },
    async list(f) {
      const filtered = rows.filter((r) => !f.userId || r.userId === f.userId);
      return { rows: filtered, total: filtered.length };
    },
    async findActiveBetween(from, to) {
      return rows.filter(
        (r) => r.status !== 'cancelled' && overlaps(from, to, r.startsAt, r.endsAt),
      );
    },
    async updateStatus(id, from, to) {
      const row = rows.find((r) => r.id === id);
      if (!row || !from.includes(row.status)) return undefined;
      row.status = to;
      return row;
    },
  };
  const service = createBookingService({
    bookings,
    services: {
      async findById(id) {
        return id === 'svc'
          ? {
              id: 'svc',
              name: 'Corte',
              durationMinutes: 30,
              price: '10.00',
              active: true,
              createdAt: NOW,
              ...serviceOverrides,
            }
          : undefined;
      },
    },
    hours,
    now: () => NOW,
  });
  return { service, rows };
}

// Lunes 2030-01-07, 10:00 hora de Madrid
const LUNES_10 = '2030-01-07T10:00:00+01:00';

describe('BookingService.create', () => {
  it('crea una reserva pendiente con la hora de fin calculada', async () => {
    const { service } = setup();
    const b = await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });
    expect(b.status).toBe('pending');
    expect(b.userId).toBe('u1');
    expect(b.endsAt.toISOString()).toBe('2030-01-07T09:30:00.000Z');
  });

  it('422 BOOKING_IN_PAST si la fecha ya pasó', async () => {
    const { service } = setup();
    await expect(
      service.create(user, { serviceId: 'svc', startsAt: '2029-12-31T10:00:00+01:00' }),
    ).rejects.toMatchObject({ statusCode: 422, code: 'BOOKING_IN_PAST' });
  });

  it('422 OUTSIDE_BUSINESS_HOURS fuera de horario', async () => {
    const { service } = setup();
    await expect(
      service.create(user, { serviceId: 'svc', startsAt: '2030-01-07T08:00:00+01:00' }),
    ).rejects.toMatchObject({ statusCode: 422, code: 'OUTSIDE_BUSINESS_HOURS' });
  });

  it('409 SLOT_TAKEN si se solapa con otra reserva activa', async () => {
    const { service } = setup();
    await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });
    await expect(
      service.create(user2, { serviceId: 'svc', startsAt: '2030-01-07T10:15:00+01:00' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'SLOT_TAKEN' });
  });

  it('permite reservas contiguas', async () => {
    const { service } = setup();
    await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });
    await expect(
      service.create(user2, { serviceId: 'svc', startsAt: '2030-01-07T10:30:00+01:00' }),
    ).resolves.toBeDefined();
  });

  it('404 si el servicio no existe y 422 si está inactivo', async () => {
    await expect(
      setup().service.create(user, { serviceId: 'nope', startsAt: LUNES_10 }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      setup({ active: false }).service.create(user, { serviceId: 'svc', startsAt: LUNES_10 }),
    ).rejects.toMatchObject({ statusCode: 422, code: 'SERVICE_INACTIVE' });
  });
});

describe('BookingService permisos y estados', () => {
  it('otro usuario no puede ver ni cancelar la reserva (404)', async () => {
    const { service } = setup();
    const b = await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });
    await expect(service.get(user2, b.id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.cancel(user2, b.id)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('el admin puede ver, confirmar y cancelar cualquier reserva', async () => {
    const { service } = setup();
    const b = await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });
    expect((await service.get(admin, b.id)).id).toBe(b.id);
    expect((await service.confirm(admin, b.id)).status).toBe('confirmed');
    expect((await service.cancel(admin, b.id)).status).toBe('cancelled');
  });

  it('un usuario normal no puede confirmar (403)', async () => {
    const { service } = setup();
    const b = await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });
    await expect(service.confirm(user, b.id)).rejects.toMatchObject({ statusCode: 403 });
  });

  it('no se puede confirmar ni cancelar de nuevo una reserva cancelada (409)', async () => {
    const { service } = setup();
    const b = await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });
    await service.cancel(user, b.id);
    await expect(service.cancel(user, b.id)).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.confirm(admin, b.id)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('un usuario solo lista sus reservas aunque pida las de otro', async () => {
    const { service } = setup();
    await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });
    await service.create(user2, { serviceId: 'svc', startsAt: '2030-01-07T11:00:00+01:00' });
    const page = await service.list(user, { page: 1, pageSize: 20, userId: 'u2' });
    expect(page.data).toHaveLength(1);
    expect(page.data[0]!.userId).toBe('u1');
    const all = await service.list(admin, { page: 1, pageSize: 20 });
    expect(all.data).toHaveLength(2);
  });
});

describe('BookingService.availability', () => {
  const horas = (slots: Date[]) => slots.map((s) => s.toISOString().slice(11, 16));

  it('ofrece huecos cada media hora dentro del horario y quita los ocupados', async () => {
    const { service } = setup();
    await service.create(user, { serviceId: 'svc', startsAt: LUNES_10 });

    const { slots } = await service.availability('svc', '2030-01-07');

    // 09:00 a 19:30 hora de Madrid son 22 huecos; uno está reservado.
    expect(slots).toHaveLength(21);
    expect(horas(slots)).toContain('08:00');
    expect(horas(slots)).not.toContain('09:00');
  });

  it('no ofrece nada en domingo', async () => {
    const { service } = setup();
    expect((await service.availability('svc', '2030-01-06')).slots).toEqual([]);
  });

  it('404 si el servicio no existe', async () => {
    const { service } = setup();
    await expect(service.availability('otro', '2030-01-07')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
