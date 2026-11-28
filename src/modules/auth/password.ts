import argon2 from 'argon2';

/** Hash con argon2id (recomendado por OWASP); la sal va incluida en el propio hash. */
export const hashPassword = (plain: string): Promise<string> => argon2.hash(plain);

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}
