export function shellQuote(value) {
  return "'" + String(value).split("'").join("'\\''") + "'";
}

/**
 * Construye un comando curl equivalente al request enviado.
 * La firma es opcional (los envíos sin firma no llevan el header).
 */
export function buildCurl({ url, signature, rawBody }) {
  const lines = [
    'curl -i -X POST ' + shellQuote(url),
    "  -H 'Content-Type: application/json'",
  ];
  if (signature) lines.push('  -H ' + shellQuote('X-Hub-Signature-256: ' + signature));
  lines.push('  --data-raw ' + shellQuote(rawBody));
  return lines.join(' \\\n');
}
