import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { verifySignature } from '../src/verify.ts';

const SECRET = 'unit-secret';
const BODY = Buffer.from(JSON.stringify({ event: 'push' }), 'utf8');

function validSig(body: Buffer = BODY, secret: string = SECRET): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
}

test('firma válida devuelve true', (): void => {
  assert.equal(verifySignature(BODY, validSig(), SECRET), true);
});

test('rawBody undefined devuelve false', (): void => {
  assert.equal(verifySignature(undefined, validSig(), SECRET), false);
});

test('secret vacío devuelve false', (): void => {
  assert.equal(verifySignature(BODY, validSig(), ''), false);
});

test('firma sin prefijo sha256= devuelve false', (): void => {
  assert.equal(verifySignature(BODY, 'deadbeef', SECRET), false);
});

test('firma de distinto largo devuelve false sin comparar', (): void => {
  assert.equal(verifySignature(BODY, 'sha256=abc', SECRET), false);
});

test('HMAC incorrecto del mismo largo devuelve false', (): void => {
  assert.equal(verifySignature(BODY, validSig(BODY, 'otro-secreto'), SECRET), false);
});

test('body distinto invalida la firma', (): void => {
  const other = Buffer.from(JSON.stringify({ event: 'pull' }), 'utf8');
  assert.equal(verifySignature(other, validSig(), SECRET), false);
});
