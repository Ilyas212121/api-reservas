import { describe, expect, it } from 'vitest';
import { createAuthService } from '../../src/modules/auth/service.js';
import type { NewUser, UserRepository, UserRow } from '../../src/modules/users/repository.js';
import { verifyPassword } from '../../src/modules/auth/password.js';
import { AppError } from '../../src/shared/errors.js';

/** Repositorio en memoria: permite probar el servicio sin base de datos. */
function fakeRepo() {
  const rows: UserRow[] = [];
  const repo: UserRepository = {
    async findByEmail(email) {
      return rows.find((r) => r.email === email);
    },
    async findById(id) {
      return rows.find((r) => r.id === id);
    },
    async create(data: NewUser) {
      if (rows.some((r) => r.email === data.email)) return undefined;
      const row: UserRow = {
        id: crypto.randomUUID(),
        createdAt: new Date(),
        ...data,
        role: data.role ?? 'user',
      };
      rows.push(row);
      return row;
    },
  };
  return { repo, rows };
}

describe('AuthService', () => {
  it('registra con rol user y guarda la contraseña hasheada (nunca en claro)', async () => {
    const { repo, rows } = fakeRepo();
    const service = createAuthService(repo);
    const user = await service.register({
      email: 'A@Test.com',
      name: 'Ana',
      password: 'password123',
    });

    expect(user.role).toBe('user');
    expect(user.email).toBe('a@test.com');
    expect(user).not.toHaveProperty('passwordHash');
    const stored = rows[0]!;
    expect(stored.passwordHash).not.toContain('password123');
    expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(stored.passwordHash, 'password123')).toBe(true);
  });

  it('lanza 409 si el email ya existe', async () => {
    const service = createAuthService(fakeRepo().repo);
    const input = { email: 'a@test.com', name: 'Ana', password: 'password123' };
    await service.register(input);
    await expect(service.register(input)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('login correcto devuelve el usuario', async () => {
    const service = createAuthService(fakeRepo().repo);
    await service.register({ email: 'a@test.com', name: 'Ana', password: 'password123' });
    const user = await service.login({ email: 'a@test.com', password: 'password123' });
    expect(user.email).toBe('a@test.com');
  });

  it('login con contraseña errónea o email inexistente da 401 con el mismo mensaje', async () => {
    const service = createAuthService(fakeRepo().repo);
    await service.register({ email: 'a@test.com', name: 'Ana', password: 'password123' });

    const errores: AppError[] = [];
    for (const input of [
      { email: 'a@test.com', password: 'incorrecta' },
      { email: 'noexiste@test.com', password: 'password123' },
    ]) {
      await service.login(input).catch((e: AppError) => errores.push(e));
    }
    expect(errores.map((e) => e.statusCode)).toEqual([401, 401]);
    expect(errores[0]!.message).toBe(errores[1]!.message);
  });
});
