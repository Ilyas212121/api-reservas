import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runMigrations } from '../../src/db/migrate.js';

/**
 * Prepara una base de datos PostgreSQL REAL para los tests.
 * - Si existe TEST_DATABASE_URL (p. ej. en CI), se usa esa.
 * - Si no, se arranca un PostgreSQL embebido temporal.
 */
export default async function setup() {
  const externa = process.env.TEST_DATABASE_URL;
  if (externa) {
    process.env.DATABASE_URL = externa;
    await runMigrations(externa);
    return;
  }

  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const dir = mkdtempSync(path.join(tmpdir(), 'api-reservas-pg-'));
  const port = 54000 + Math.floor(Math.random() * 1000);
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: false,
    onLog: () => {},
    onError: () => {},
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('reservas_test');
  const url = `postgres://postgres:postgres@localhost:${port}/reservas_test`;
  process.env.DATABASE_URL = url;
  await runMigrations(url);

  return async () => {
    await pg.stop();
    rmSync(dir, { recursive: true, force: true });
  };
}
