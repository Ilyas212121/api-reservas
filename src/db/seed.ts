import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { createDb, type Database } from './client.js';
import { services, users } from './schema.js';
import { hashPassword } from '../modules/auth/password.js';

/** Credenciales SOLO para desarrollo. Se documentan en el README. */
export const SEED_USERS = [
  { email: 'admin@example.com', name: 'Administrador', password: 'Admin1234!', role: 'admin' },
  { email: 'user@example.com', name: 'Usuario de prueba', password: 'User1234!', role: 'user' },
] as const;

const SEED_SERVICES = [
  { name: 'Corte de pelo', durationMinutes: 30, price: '14.00' },
  { name: 'Arreglo de barba', durationMinutes: 20, price: '8.00' },
  { name: 'Corte + barba', durationMinutes: 45, price: '20.00' },
  { name: 'Afeitado clásico', durationMinutes: 30, price: '12.00' },
];

/** Idempotente: se puede ejecutar varias veces sin duplicar datos. */
export async function seedDatabase(db: Database): Promise<void> {
  for (const u of SEED_USERS) {
    await db
      .insert(users)
      .values({
        email: u.email,
        name: u.name,
        role: u.role,
        passwordHash: await hashPassword(u.password),
      })
      .onConflictDoNothing();
  }
  for (const s of SEED_SERVICES) {
    const [existing] = await db.select().from(services).where(eq(services.name, s.name)).limit(1);
    if (!existing) await db.insert(services).values(s);
  }
}

// Ejecución directa: `npm run db:seed`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL');
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SEED !== 'true') {
    throw new Error(
      'El seed crea usuarios con contraseñas públicas. En producción exige ALLOW_SEED=true.',
    );
  }
  const { db, pool } = createDb(url);
  try {
    await seedDatabase(db);
    // eslint-disable-next-line no-console
    console.log('Seed aplicado: admin@example.com / user@example.com (solo desarrollo)');
  } finally {
    await pool.end();
  }
}
