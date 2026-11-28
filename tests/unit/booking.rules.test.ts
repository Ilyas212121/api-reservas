import { describe, expect, it } from 'vitest';
import type { BusinessHours } from '../../src/config/business-hours.js';
import {
  canAccessBooking,
  canConfirmBooking,
  canTransition,
  computeEnd,
  isInPast,
  isWithinBusinessHours,
  overlaps,
} from '../../src/modules/bookings/rules.js';

const hours: BusinessHours = {
  openMinutes: 9 * 60,
  closeMinutes: 20 * 60,
  days: [1, 2, 3, 4, 5, 6], // lunes a sábado
  timeZone: 'Europe/Madrid',
};
const at = (iso: string) => new Date(iso);

describe('computeEnd', () => {
  it('suma la duración en minutos', () => {
    expect(computeEnd(at('2030-01-07T09:00:00Z'), 45).toISOString()).toBe(
      '2030-01-07T09:45:00.000Z',
    );
  });
});

describe('isInPast', () => {
  const now = at('2030-01-07T09:00:00Z');
  it('detecta el pasado y el instante actual', () => {
    expect(isInPast(at('2030-01-07T08:59:00Z'), now)).toBe(true);
    expect(isInPast(at('2030-01-07T09:00:00Z'), now)).toBe(true);
  });
  it('permite el futuro', () => {
    expect(isInPast(at('2030-01-07T09:01:00Z'), now)).toBe(false);
  });
});

describe('overlaps', () => {
  const a = [at('2030-01-07T10:00:00Z'), at('2030-01-07T11:00:00Z')] as const;
  it('detecta solape parcial, contenido y exacto', () => {
    expect(overlaps(...a, at('2030-01-07T10:30:00Z'), at('2030-01-07T11:30:00Z'))).toBe(true);
    expect(overlaps(...a, at('2030-01-07T10:15:00Z'), at('2030-01-07T10:45:00Z'))).toBe(true);
    expect(overlaps(...a, ...a)).toBe(true);
  });
  it('citas contiguas NO se solapan', () => {
    expect(overlaps(...a, at('2030-01-07T11:00:00Z'), at('2030-01-07T12:00:00Z'))).toBe(false);
    expect(overlaps(...a, at('2030-01-07T09:00:00Z'), at('2030-01-07T10:00:00Z'))).toBe(false);
  });
  it('citas separadas no se solapan', () => {
    expect(overlaps(...a, at('2030-01-07T13:00:00Z'), at('2030-01-07T14:00:00Z'))).toBe(false);
  });
});

describe('isWithinBusinessHours (09:00-20:00 Madrid, lunes a sábado)', () => {
  // 2030-01-07 es lunes; en enero Madrid va en UTC+1.
  it('acepta una cita dentro del horario', () => {
    expect(
      isWithinBusinessHours(at('2030-01-07T09:00:00Z'), at('2030-01-07T09:30:00Z'), hours),
    ).toBe(true);
  });
  it('acepta empezar justo a la apertura y acabar justo al cierre', () => {
    expect(
      isWithinBusinessHours(at('2030-01-07T08:00:00Z'), at('2030-01-07T08:30:00Z'), hours),
    ).toBe(true);
    expect(
      isWithinBusinessHours(at('2030-01-07T18:30:00Z'), at('2030-01-07T19:00:00Z'), hours),
    ).toBe(true);
  });
  it('rechaza empezar antes de abrir', () => {
    expect(
      isWithinBusinessHours(at('2030-01-07T07:30:00Z'), at('2030-01-07T08:00:00Z'), hours),
    ).toBe(false);
  });
  it('rechaza una cita que acaba después del cierre', () => {
    expect(
      isWithinBusinessHours(at('2030-01-07T18:45:00Z'), at('2030-01-07T19:15:00Z'), hours),
    ).toBe(false);
  });
  it('rechaza los domingos (día no laborable)', () => {
    expect(
      isWithinBusinessHours(at('2030-01-06T10:00:00Z'), at('2030-01-06T10:30:00Z'), hours),
    ).toBe(false);
  });
  it('usa la hora LOCAL: en verano 09:00Z son las 11:00 y sí entra', () => {
    expect(
      isWithinBusinessHours(at('2030-07-01T07:00:00Z'), at('2030-07-01T07:30:00Z'), hours),
    ).toBe(true);
    // 18:30Z en verano son las 20:30 locales: fuera de horario
    expect(
      isWithinBusinessHours(at('2030-07-01T18:30:00Z'), at('2030-07-01T19:00:00Z'), hours),
    ).toBe(false);
  });
  it('rechaza una cita que cruza la medianoche', () => {
    expect(
      isWithinBusinessHours(at('2030-01-07T22:45:00Z'), at('2030-01-07T23:15:00Z'), hours),
    ).toBe(false);
  });
});

describe('permisos', () => {
  const owner = { id: 'u1', role: 'user' as const };
  const other = { id: 'u2', role: 'user' as const };
  const admin = { id: 'a1', role: 'admin' as const };
  const booking = { userId: 'u1' };

  it('el dueño y el admin acceden; otro usuario no', () => {
    expect(canAccessBooking(owner, booking)).toBe(true);
    expect(canAccessBooking(admin, booking)).toBe(true);
    expect(canAccessBooking(other, booking)).toBe(false);
  });
  it('solo el admin confirma', () => {
    expect(canConfirmBooking(admin)).toBe(true);
    expect(canConfirmBooking(owner)).toBe(false);
  });
});

describe('transiciones de estado', () => {
  it('permite las transiciones válidas', () => {
    expect(canTransition('pending', 'confirmed')).toBe(true);
    expect(canTransition('pending', 'cancelled')).toBe(true);
    expect(canTransition('confirmed', 'cancelled')).toBe(true);
  });
  it('rechaza las inválidas', () => {
    expect(canTransition('cancelled', 'confirmed')).toBe(false);
    expect(canTransition('cancelled', 'cancelled')).toBe(false);
    expect(canTransition('confirmed', 'confirmed')).toBe(false);
    expect(canTransition('confirmed', 'pending')).toBe(false);
  });
});
