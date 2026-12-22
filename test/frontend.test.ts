import './helpers/env.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { signWebhook } from '../public/js/crypto.js';
import { EVENT_PRESETS, EVENT_TYPES, payloadTemplate } from '../public/js/event-presets.js';
import { buildCurl, shellQuote } from '../public/js/curl.js';

test('signWebhook produce la misma firma HMAC-SHA256 que node:crypto', async (): Promise<void> => {
  const raw = JSON.stringify({ event: 'push', payload: { ref: 'refs/heads/main' } });
  const sig = await signWebhook(raw, 'demo-secret');
  const expected = `sha256=${crypto.createHmac('sha256', 'demo-secret').update(raw).digest('hex')}`;
  assert.equal(sig, expected);
});

test('signWebhook falla claro si no hay Web Crypto (contexto no seguro)', async (): Promise<void> => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  try {
    Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true, writable: true });
    await assert.rejects(() => signWebhook('{}', 'x'), /Web Crypto no disponible/);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'crypto', descriptor);
  }
});

test('presets por tipo: cada evento demo tiene payload JSON editable', (): void => {
  assert.deepEqual([...EVENT_TYPES].sort(), ['issues', 'ping', 'pull_request', 'push', 'release']);
  for (const type of EVENT_TYPES) {
    const parsed = JSON.parse(payloadTemplate(type));
    assert.equal(typeof parsed, 'object');
    assert.ok(Object.keys(parsed).length > 0, type);
    assert.ok(Object.hasOwn(EVENT_PRESETS, type), type);
  }
  assert.match(payloadTemplate('push'), /"ref": "refs\/heads\/main"/);
  assert.equal(payloadTemplate('desconocido'), '{}');
});

test('shellQuote escapa comillas simples', (): void => {
  assert.equal(shellQuote("a'b"), "'a'\\''b'");
  assert.equal(shellQuote('simple'), "'simple'");
});

test('buildCurl arma el comando con firma y sin firma', (): void => {
  const withSig = buildCurl({
    url: 'http://localhost:3000/api/webhooks',
    signature: 'sha256=abc',
    rawBody: '{"a":"x\'y"}',
  });
  assert.match(withSig, /^curl -i -X POST 'http:\/\/localhost:3000\/api\/webhooks' \\$/m);
  assert.ok(withSig.includes("-H 'Content-Type: application/json'"));
  assert.ok(withSig.includes("-H 'X-Hub-Signature-256: sha256=abc'"));
  assert.ok(withSig.includes("'{\"a\":\"x'\\''y\"}'"));

  const withoutSig = buildCurl({
    url: 'http://localhost:3000/api/webhooks',
    signature: null,
    rawBody: '{}',
  });
  assert.ok(!withoutSig.includes('X-Hub-Signature'));
  assert.ok(withoutSig.includes("--data-raw '{}'"));
});
