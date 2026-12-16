import crypto from 'node:crypto';

/**
 * Verifica la firma estilo GitHub: X-Hub-Signature-256: sha256=<hmac>.
 * Comparación en tiempo constante para no filtrar por timing.
 */
export function verifySignature(
  rawBody: Buffer | undefined,
  signature: string,
  secret: string,
): boolean {
  if (!rawBody || !signature || !secret) return false;
  if (!signature.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
