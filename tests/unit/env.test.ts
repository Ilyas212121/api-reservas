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
