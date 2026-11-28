import { describe, expect, it } from 'vitest';
import { localDayRange, zonedParts, zonedTimeToUtc } from '../../src/shared/time.js';

const MADRID = 'Europe/Madrid';

describe('utilidades de zona horaria', () => {
  it('convierte un instante UTC a hora local (invierno, UTC+1)', () => {
    const p = zonedParts(new Date('2030-01-07T09:00:00Z'), MADRID);
    expect(p).toMatchObject({ day: 7, hour: 10, minute: 0, isoWeekday: 1 });
  });

  it('convierte un instante UTC a hora local (verano, UTC+2)', () => {
    const p = zonedParts(new Date('2030-07-01T08:00:00Z'), MADRID);
    expect(p).toMatchObject({ hour: 10, isoWeekday: 1 });
  });

  it('zonedTimeToUtc es la inversa', () => {
    expect(zonedTimeToUtc(2030, 1, 7, 10, 0, MADRID).toISOString()).toBe(
      '2030-01-07T09:00:00.000Z',
    );
    expect(zonedTimeToUtc(2030, 7, 1, 10, 0, MADRID).toISOString()).toBe(
      '2030-07-01T08:00:00.000Z',
    );
  });

  it('el día local de invierno dura 24 h', () => {
    const { from, to } = localDayRange('2030-01-07', MADRID);
    expect(from.toISOString()).toBe('2030-01-06T23:00:00.000Z');
    expect(to.toISOString()).toBe('2030-01-07T23:00:00.000Z');
  });

  it('el día del cambio de hora de marzo dura 23 h', () => {
    // En 2030 el cambio a horario de verano es el domingo 31 de marzo.
    const { from, to } = localDayRange('2030-03-31', MADRID);
    expect((to.getTime() - from.getTime()) / 3_600_000).toBe(23);
  });
});
