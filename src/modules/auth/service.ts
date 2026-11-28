import { conflict, unauthorized } from '../../shared/errors.js';
import type { UserRepository } from '../users/repository.js';
import { toPublicUser, type PublicUser } from '../users/schemas.js';
import type { LoginInput, RegisterInput } from './schemas.js';
import { hashPassword, verifyPassword } from './password.js';

export interface AuthService {
  register(input: RegisterInput): Promise<PublicUser>;
  login(input: LoginInput): Promise<PublicUser>;
}

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function createAuthService(users: UserRepository): AuthService {
  // Hash de relleno: así el login tarda lo mismo exista o no el email (evita enumerar usuarios).
  const dummyHash = hashPassword('relleno-para-igualar-tiempos');

  return {
    async register(input) {
      const passwordHash = await hashPassword(input.password);
      // El rol nunca viene del cliente: todo registro público es 'user'.
      const created = await users.create({
        email: normalizeEmail(input.email),
        name: input.name,
        passwordHash,
        role: 'user',
      });
      if (!created) throw conflict('EMAIL_TAKEN', 'Ya existe una cuenta con ese email');
      return toPublicUser(created);
    },

    async login(input) {
      const user = await users.findByEmail(normalizeEmail(input.email));
      const ok = await verifyPassword(user?.passwordHash ?? (await dummyHash), input.password);
      if (!user || !ok) throw unauthorized('Email o contraseña incorrectos');
      return toPublicUser(user);
    },
  };
}
