import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

describe('loadEnv', () => {
  it('aplica valores por defecto', () => {
    const env = loadEnv({ DATABASE_URL: 'postgres://x', JWT_SECRET: 'x'.repeat(32) });
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
  });

  it('convierte PORT a número', () => {
    expect(
      loadEnv({ PORT: '8080', DATABASE_URL: 'postgres://x', JWT_SECRET: 'x'.repeat(32) }).PORT,
    ).toBe(8080);
  });

  it('lanza un error claro si un valor es inválido', () => {
    expect(() =>
      loadEnv({ PORT: 'abc', DATABASE_URL: 'postgres://x', JWT_SECRET: 'x'.repeat(32) }),
    ).toThrow(/Configuración de entorno inválida/);
  });
});

describe('loadEnv (DATABASE_URL)', () => {
  it('exige DATABASE_URL', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });
});

describe('loadEnv (JWT_SECRET)', () => {
  it('rechaza un secreto JWT demasiado corto', () => {
    expect(() => loadEnv({ DATABASE_URL: 'postgres://x', JWT_SECRET: 'corto' })).toThrow(
      /JWT_SECRET/,
    );
  });
});

describe('loadEnv (horario laboral)', () => {
  const base = { DATABASE_URL: 'postgres://x', JWT_SECRET: 'x'.repeat(32) };

  it('tiene un horario por defecto', () => {
    const env = loadEnv(base);
    expect(env).toMatchObject({
      BUSINESS_OPEN: '09:00',
      BUSINESS_CLOSE: '20:00',
      BUSINESS_TIMEZONE: 'Europe/Madrid',
    });
  });

  it('rechaza formatos de hora, días o zona horaria inválidos', () => {
    expect(() => loadEnv({ ...base, BUSINESS_OPEN: '9am' })).toThrow(/BUSINESS_OPEN/);
    expect(() => loadEnv({ ...base, BUSINESS_DAYS: '0,8' })).toThrow(/BUSINESS_DAYS/);
    expect(() => loadEnv({ ...base, BUSINESS_TIMEZONE: 'Marte/Olimpo' })).toThrow(
      /BUSINESS_TIMEZONE/,
    );
  });

  it('rechaza un cierre anterior a la apertura', () => {
    expect(() => loadEnv({ ...base, BUSINESS_OPEN: '18:00', BUSINESS_CLOSE: '09:00' })).toThrow(
      /BUSINESS_CLOSE/,
    );
  });
});
