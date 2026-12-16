import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import { app } from '../src/app.ts';
import { clearEvents } from '../src/store.ts';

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

test('GET / expone docs y health', async (): Promise<void> => {
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  assert.equal(res.body.docs, '/openapi.json');
  assert.equal(res.body.health, '/health');
});

test('GET /ready responde ready', async (): Promise<void> => {
  const res = await request(app).get('/ready');
  assert.equal(res.status, 200);
  assert.equal(res.body.ready, true);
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
  const res = await request(app)
    .post('/api/webhooks')
    .set('X-Hub-Signature-256', sign(body))
    .send(body);
  assert.equal(res.status, 202);
  assert.ok(res.body.id);

  const list = await request(app).get('/api/events');
  assert.equal(list.body.count, 1);
  assert.equal(list.body.events[0].event, 'push');
});

test('POST conserva delivery y el detalle lo expone', async (): Promise<void> => {
  clearEvents();
  const body = { event: 'ping', payload: {}, delivery: 'd-42' };
  const created = await request(app)
    .post('/api/webhooks')
    .set('X-Hub-Signature-256', sign(body))
    .send(body);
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
  const res = await request(app)
    .post('/api/webhooks')
    .set('X-Hub-Signature-256', sign(body))
    .send(body);
  assert.equal(res.status, 400);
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
