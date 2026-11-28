import { describe, expect, it } from 'vitest';
import { buildPage, offsetOf, paginationQuerySchema } from '../../src/shared/pagination.js';

describe('paginación', () => {
  it('aplica valores por defecto y convierte texto a número', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '5' })).toEqual({
      page: 3,
      pageSize: 5,
    });
  });

  it('rechaza page < 1 y pageSize > 100', () => {
    expect(paginationQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
  });

  it('calcula el offset y los metadatos', () => {
    const q = { page: 3, pageSize: 10 };
    expect(offsetOf(q)).toBe(20);
    expect(buildPage([1, 2], 25, q).meta).toEqual({
      page: 3,
      pageSize: 10,
      total: 25,
      totalPages: 3,
    });
  });
});
