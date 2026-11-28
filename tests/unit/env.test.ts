import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

describe('loadEnv', () => {
  it('aplica valores por defecto', () => {
    const env = loadEnv({ DATABASE_URL: 'postgres://x' });
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
  });

  it('convierte PORT a número', () => {
    expect(loadEnv({ PORT: '8080', DATABASE_URL: 'postgres://x' }).PORT).toBe(8080);
  });

  it('lanza un error claro si un valor es inválido', () => {
    expect(() => loadEnv({ PORT: 'abc', DATABASE_URL: 'postgres://x' })).toThrow(
      /Configuración de entorno inválida/,
    );
  });
});

describe('loadEnv (DATABASE_URL)', () => {
  it('exige DATABASE_URL', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });
});
