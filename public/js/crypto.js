/**
 * Firma un webhook con HMAC-SHA256 usando Web Crypto (solo en el navegador).
 * Devuelve el header listo: `sha256=<hex>`. El secreto no sale del cliente.
 */
export async function signWebhook(rawBody, secret) {
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) {
    throw new Error('Web Crypto no disponible: abrí este dashboard por localhost o HTTPS');
  }
  const enc = new TextEncoder();
  const key = await subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const buf = await subtle.sign('HMAC', key, enc.encode(rawBody));
  const hex = Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return 'sha256=' + hex;
}
