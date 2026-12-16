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

test('POST sin firma devuelve 401 y no guarda', async (): Promise<void> => {
  clearEvents();
  const body = { event: 'push', payload: { ref: 'main' } };
  const res = await request(app).post('/api/webhooks').send(body);
  assert.equal(res.status, 401);

  const list = await request(app).get('/api/events');
  assert.equal(list.body.count, 0);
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
