import { sendWebhook } from './api.js';
import { signWebhook } from './crypto.js';
import { buildCurl } from './curl.js';
import { payloadTemplate } from './event-presets.js';

export function initConsolePanel({ onSent } = {}) {
  const el = (id) => document.getElementById(id);
  const form = el('webhook-form');
  const eventInput = el('wh-event');
  const deliveryInput = el('wh-delivery');
  const payloadInput = el('wh-payload');
  const secretInput = el('wh-secret');
  const statusEl = el('wh-status');
  const metaEl = el('wh-meta');
  const respEl = el('wh-resp');
  const curlEl = el('wh-curl');
  const buttons = Array.from(form.querySelectorAll('button'));

  // Valores predefinidos por tipo: al elegir un evento se carga su payload de ejemplo.
  function applyPreset() {
    payloadInput.value = payloadTemplate(eventInput.value);
  }
  eventInput.addEventListener('change', applyPreset);
  applyPreset();

  function render(kind, title, meta, body, curl) {
    statusEl.textContent = title;
    statusEl.className = 'pill ' + kind;
    metaEl.textContent = meta || '';
    respEl.textContent = body || '';
    curlEl.textContent = curl || '';
  }

  function currentRaw() {
    const text = payloadInput.value.trim();
    let payload = {};
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error('El payload no es JSON válido');
      }
    }
    const body = { event: eventInput.value.trim(), payload };
    const delivery = deliveryInput.value.trim();
    if (delivery) body.delivery = delivery;
    return JSON.stringify(body);
  }

  async function send(mode) {
    let raw;
    let signature = null;
    try {
      if (mode === 'bad-payload') raw = JSON.stringify({ event: '', payload: {} });
      else raw = currentRaw();

      if (mode === 'signed' || mode === 'bad-payload') {
        const secret = secretInput.value;
        if (!secret) throw new Error('Escribí el WEBHOOK_SECRET para poder calcular la firma');
        signature = await signWebhook(raw, secret);
      } else if (mode === 'bad-sig') {
        signature = await signWebhook(raw, 'secreto-invalido');
      }
    } catch (err) {
      render('warn', 'No se envió', err.message || String(err), '', '');
      return;
    }

    const curl = buildCurl({ url: location.origin + '/api/webhooks', signature, rawBody: raw });
    buttons.forEach((b) => {
      b.disabled = true;
    });
    try {
      const res = await sendWebhook({ rawBody: raw, signature });
      let pretty = res.text;
      try {
        pretty = JSON.stringify(JSON.parse(res.text), null, 2);
      } catch {}
      const meta = ['x-request-id: ' + (res.requestId || '—')];
      if (res.retryAfter) meta.push('retry-after: ' + res.retryAfter);
      render(res.ok ? 'ok' : 'err', res.status + ' ' + res.statusText, meta.join(' · '), pretty, curl);
    } catch (err) {
      render('err', 'Error de red', String(err.message || err), '', curl);
    } finally {
      buttons.forEach((b) => {
        b.disabled = false;
      });
    }
    if (onSent) onSent();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    send('signed');
  });
  el('btn-send-unsigned').addEventListener('click', () => send('unsigned'));
  el('btn-send-bad-sig').addEventListener('click', () => send('bad-sig'));
  el('btn-send-bad-payload').addEventListener('click', () => send('bad-payload'));
}
