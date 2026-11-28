import { unauthorized } from '../../shared/errors.js';
import type { UserRepository } from './repository.js';
import { toPublicUser, type PublicUser } from './schemas.js';

export interface UserService {
  getProfile(userId: string): Promise<PublicUser>;
}

export function createUserService(users: UserRepository): UserService {
  return {
    async getProfile(userId) {
      const user = await users.findById(userId);
      // Token válido de un usuario que ya no existe -> se trata como no autenticado.
      if (!user) throw unauthorized('El usuario del token ya no existe');
      return toPublicUser(user);
    },
  };
}
