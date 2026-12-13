import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';

describe('GET /health', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp(loadEnv({ ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'silent' }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
  });

  it('con la web compilada, la raíz la muestra', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'web-'));
    writeFileSync(path.join(dir, 'index.html'), '<title>Reservas</title>');
    const conWeb = await buildApp(
      loadEnv({ ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'silent', WEB_DIR: dir }),
    );
    await conWeb.ready();
    const res = await request(conWeb.server).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>Reservas</title>');
    await conWeb.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('responde 200 con status ok', async () => {
    const res = await request(app.server).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('la dirección raíz lleva a la documentación', async () => {
    const res = await request(app.server).get('/');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/docs');
  });
});
