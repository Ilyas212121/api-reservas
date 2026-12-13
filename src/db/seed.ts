import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { createDb, type Database } from './client.js';
import { bookings, services, users } from './schema.js';
import { zonedTimeToUtc } from '../shared/time.js';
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

const CLIENTES = ['Lucía Martín', 'Carlos Ruiz', 'Amina El Idrissi', 'Javier López'];
// Horas de ejemplo de cada uno de los próximos días, separadas para que no se solapen.
const AGENDA = [[11, 12.5, 17], [12.5, 18.5], [11, 13, 17, 18.5], [16], [11, 17]];

/**
 * Llena los próximos días de citas ficticias para que la demo no salga vacía.
 * Solo actúa si no hay ninguna reserva.
 */
export async function seedDemoBookings(db: Database, now = new Date()): Promise<void> {
  const [alguna] = await db.select().from(bookings).limit(1);
  if (alguna) return;
  const lista = await db.select().from(services);
  if (lista.length === 0) return;

  // Cuentas sin contraseña utilizable: nadie puede entrar con ellas.
  const passwordHash = await hashPassword(crypto.randomUUID());
  await db
    .insert(users)
    .values(
      CLIENTES.map((name, i) => ({ name, email: `cliente${i + 1}@example.com`, passwordHash })),
    )
    .onConflictDoNothing();
  const clientes = (await db.select().from(users)).filter((u) => u.email.startsWith('cliente'));

  let n = 0;
  let dias = 0;
  for (let salto = 1; dias < AGENDA.length; salto++) {
    const d = new Date(now.getTime() + salto * 86_400_000);
    if (d.getUTCDay() === 0) continue;
    for (const hora of AGENDA[dias]!) {
      const startsAt = zonedTimeToUtc(
        d.getUTCFullYear(),
        d.getUTCMonth() + 1,
        d.getUTCDate(),
        Math.floor(hora),
        (hora % 1) * 60,
        'Europe/Madrid',
      );
      const servicio = lista[n % lista.length]!;
      await db.insert(bookings).values({
        userId: clientes[n % clientes.length]!.id,
        serviceId: servicio.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + servicio.durationMinutes * 60_000),
        status: n % 3 === 0 ? 'pending' : 'confirmed',
      });
      n++;
    }
    dias++;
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
    await seedDemoBookings(db);
    // eslint-disable-next-line no-console
    console.log('Seed aplicado: admin@example.com / user@example.com (solo desarrollo)');
  } finally {
    await pool.end();
  }
}
