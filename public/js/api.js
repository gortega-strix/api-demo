export async function sendWebhook({ rawBody, signature }) {
  const headers = { 'Content-Type': 'application/json' };
  if (signature) headers['X-Hub-Signature-256'] = signature;
  const res = await fetch('/api/webhooks', { method: 'POST', headers, body: rawBody });
  const text = await res.text();
  return {
    ok: res.ok,
    status: res.status,
    statusText: res.statusText,
    requestId: res.headers.get('x-request-id'),
    retryAfter: res.headers.get('retry-after'),
    text,
  };
}

export async function fetchEvents({ type, limit }) {
  const params = new URLSearchParams();
  if (type) params.set('type', type);
  params.set('limit', String(limit));
  const res = await fetch('/api/events?' + params.toString());
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

export async function fetchEvent(id) {
  const res = await fetch('/api/events/' + encodeURIComponent(id));
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

export async function deleteAllEvents() {
  const res = await fetch('/api/events', { method: 'DELETE' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

export async function fetchServiceStatus() {
  const endpoints = ['/health', '/ready', '/version'];
  return Promise.all(
    endpoints.map(async (endpoint) => {
      try {
        const res = await fetch(endpoint);
        const text = await res.text();
        let compact = text;
        try {
          compact = JSON.stringify(JSON.parse(text));
        } catch {}
        return endpoint + ' → ' + res.status + ' ' + compact;
      } catch (err) {
        return endpoint + ' → error ' + (err.message || err);
      }
    }),
  );
}
