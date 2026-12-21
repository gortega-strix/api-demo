import './helpers/env.ts';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import request from 'supertest';
import { app } from '../src/app.ts';
import { resetRateLimits } from '../src/rateLimit.ts';
import { clearEvents, closeStore } from '../src/store.ts';

const SECRET = 'test-secret-123';
process.env.WEBHOOK_SECRET = SECRET;

function sign(body: unknown): string {
  const raw = Buffer.from(JSON.stringify(body), 'utf8');
  const h = crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
  return `sha256=${h}`;
}

test('GET /health responde ok', async (): Promise<void> => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('GET /ready responde ready y verifica la base', async (): Promise<void> => {
  const res = await request(app).get('/ready');
  assert.equal(res.status, 200);
  assert.equal(res.body.ready, true);
  assert.equal(res.body.checks.database, 'ok');
});

test('GET /ready devuelve 503 si la base no responde', async (): Promise<void> => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-demo-bad-'));
  const saved = process.env.DATABASE_PATH;
  closeStore();
  process.env.DATABASE_PATH = dir; // un directorio no se puede abrir como DB
  try {
    const res = await request(app).get('/ready');
    assert.equal(res.status, 503);
    assert.equal(res.body.ready, false);
  } finally {
    closeStore();
    process.env.DATABASE_PATH = saved;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('x-request-id se respeta si viene y se genera si falta', async (): Promise<void> => {
  const echoed = await request(app).get('/health').set('x-request-id', 'req-123');
  assert.equal(echoed.headers['x-request-id'], 'req-123');
  const generated = await request(app).get('/health');
  assert.match(String(generated.headers['x-request-id']), /^[0-9a-f-]{36}$/);
});

test('GET /metrics expone formato Prometheus', async (): Promise<void> => {
  const res = await request(app).get('/metrics');
  assert.equal(res.status, 200);
  assert.match(String(res.headers['content-type']), /text\/plain/);
  assert.match(res.text, /api_demo_http_requests_total/);
  assert.match(res.text, /api_demo_webhooks_total/);
});

test('GET / sirve el dashboard HTML', async (): Promise<void> => {
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  assert.match(String(res.headers['content-type']), /text\/html/);
  assert.match(res.text, /api-demo/);
});

test('GET / incluye la consola de prueba de webhooks', async (): Promise<void> => {
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  assert.match(res.text, /id="webhook-form"/);
  assert.match(res.text, /Firmar y enviar/);
  assert.match(res.text, /crypto\.subtle/);
  assert.match(res.text, /Enviar sin firma/);
  assert.match(res.text, /Enviar firma invalida/);
});

test('DELETE /api/events borra todo y devuelve la cantidad', async (): Promise<void> => {
  clearEvents();
  const body = { event: 'push', payload: {} };
  await request(app).post('/api/webhooks').set('X-Hub-Signature-256', sign(body)).send(body);
  const del = await request(app).delete('/api/events');
  assert.equal(del.status, 200);
  assert.equal(del.body.deleted, 1);
  const list = await request(app).get('/api/events');
  assert.equal(list.body.count, 0);
});

test('GET /docs/ sirve Swagger UI', async (): Promise<void> => {
  const res = await request(app).get('/docs/');
  assert.equal(res.status, 200);
  assert.match(res.text, /swagger-ui/i);
});

test('GET /openapi.json describe endpoints y seguridad', async (): Promise<void> => {
  const res = await request(app).get('/openapi.json');
  assert.equal(res.status, 200);
  assert.equal(res.body.openapi, '3.0.3');
  assert.ok(res.body.paths['/api/webhooks'].post);
  assert.ok(res.body.paths['/docs'].get);
  assert.ok(res.body.paths['/api/events'].delete);
  assert.ok(res.body.components.securitySchemes.HubSignature256);
});

test('GET /openapi.json expone el contrato', async (): Promise<void> => {
  const res = await request(app).get('/openapi.json');
  assert.equal(res.status, 200);
  assert.ok(res.body.paths['/api/webhooks']);
  assert.ok(res.body.paths['/api/events']);
});

test('POST sin firma devuelve 401 y no guarda', async (): Promise<void> => {
  clearEvents();
  const body = { event: 'push', payload: { ref: 'main' } };
  const res = await request(app).post('/api/webhooks').send(body);
  assert.equal(res.status, 401);
  const list = await request(app).get('/api/events');
  assert.equal(list.body.count, 0);
});

test('POST sin WEBHOOK_SECRET devuelve 500', async (): Promise<void> => {
  const saved = process.env.WEBHOOK_SECRET;
  delete process.env.WEBHOOK_SECRET;
  try {
    const res = await request(app).post('/api/webhooks').send({ event: 'push', payload: {} });
    assert.equal(res.status, 500);
  } finally {
    process.env.WEBHOOK_SECRET = saved;
  }
});

test('POST con firma válida devuelve 202 y lista el evento', async (): Promise<void> => {
  clearEvents();
  const body = { event: 'push', payload: { ref: 'refs/heads/main' } };
  const res = await request(app).post('/api/webhooks').set('X-Hub-Signature-256', sign(body)).send(body);
  assert.equal(res.status, 202);
  assert.ok(res.body.id);
  assert.equal(res.body.duplicate, false);
  const list = await request(app).get('/api/events');
  assert.equal(list.body.count, 1);
  assert.equal(list.body.events[0].event, 'push');
});

test('POST con delivery repetido es idempotente (202, mismo id, duplicate true)', async (): Promise<void> => {
  clearEvents();
  const body = { event: 'ping', payload: {}, delivery: 'idem-1' };
  const first = await request(app).post('/api/webhooks').set('X-Hub-Signature-256', sign(body)).send(body);
  const second = await request(app).post('/api/webhooks').set('X-Hub-Signature-256', sign(body)).send(body);
  assert.equal(first.status, 202);
  assert.equal(second.status, 202);
  assert.equal(second.body.id, first.body.id);
  assert.equal(second.body.duplicate, true);
  const list = await request(app).get('/api/events');
  assert.equal(list.body.count, 1);
});

test('POST conserva delivery y el detalle lo expone', async (): Promise<void> => {
  clearEvents();
  const body = { event: 'ping', payload: {}, delivery: 'd-42' };
  const created = await request(app).post('/api/webhooks').set('X-Hub-Signature-256', sign(body)).send(body);
  assert.equal(created.status, 202);
  const detail = await request(app).get(`/api/events/${created.body.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.delivery, 'd-42');
});

test('GET /api/events/:id desconocido devuelve 404', async (): Promise<void> => {
  const res = await request(app).get('/api/events/no-existe');
  assert.equal(res.status, 404);
});

test('GET /api/events filtra por tipo y limita', async (): Promise<void> => {
  clearEvents();
  for (const event of ['push', 'push', 'ping']) {
    const body = { event, payload: {} };
    await request(app).post('/api/webhooks').set('X-Hub-Signature-256', sign(body)).send(body);
  }
  const filtered = await request(app).get('/api/events?type=push&limit=1');
  assert.equal(filtered.body.count, 2);
  assert.equal(filtered.body.events.length, 1);
});

test('POST inválido devuelve 400', async (): Promise<void> => {
  const body = { event: '', payload: {} };
  const res = await request(app).post('/api/webhooks').set('X-Hub-Signature-256', sign(body)).send(body);
  assert.equal(res.status, 400);
});

test('rate limit: el exceso de POST devuelve 429 con Retry-After', async (): Promise<void> => {
  const saved = process.env.WEBHOOK_RATE_LIMIT;
  process.env.WEBHOOK_RATE_LIMIT = '2';
  resetRateLimits();
  try {
    const body = { event: 'push', payload: {} };
    const send = () => request(app).post('/api/webhooks').set('X-Hub-Signature-256', sign(body)).send(body);
    const first = await send();
    const second = await send();
    const third = await send();
    assert.equal(first.status, 202);
    assert.equal(second.status, 202);
    assert.equal(third.status, 429);
    assert.ok(Number(third.headers['retry-after']) > 0);
  } finally {
    if (saved === undefined) delete process.env.WEBHOOK_RATE_LIMIT;
    else process.env.WEBHOOK_RATE_LIMIT = saved;
    resetRateLimits();
  }
});

test('GET /version expone sha', async (): Promise<void> => {
  const res = await request(app).get('/version');
  assert.equal(res.status, 200);
  assert.ok(typeof res.body.sha === 'string');
});

test('GET /version refleja GIT_SHA y BUILD_AT del entorno', async (): Promise<void> => {
  const savedSha = process.env.GIT_SHA;
  const savedBuiltAt = process.env.BUILD_AT;
  process.env.GIT_SHA = 'abc123';
  process.env.BUILD_AT = 'hoy';
  try {
    const res = await request(app).get('/version');
    assert.equal(res.body.sha, 'abc123');
    assert.equal(res.body.builtAt, 'hoy');
  } finally {
    if (savedSha === undefined) delete process.env.GIT_SHA;
    else process.env.GIT_SHA = savedSha;
    if (savedBuiltAt === undefined) delete process.env.BUILD_AT;
    else process.env.BUILD_AT = savedBuiltAt;
  }
});
