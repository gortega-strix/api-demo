import express, { type Application, type Request, type Response } from 'express';
import { z } from 'zod';
import { verifySignature } from './verify.ts';
import { addEvent, getEvent, listEvents } from './store.ts';
import { webhookRateLimiter } from './rateLimit.ts';

/** Request con el body crudo capturado para verificar el HMAC. */
interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

// Zod 4: record con key + value explícitos.
const webhookSchema = z.object({
  event: z.string().min(1).max(64),
  payload: z.record(z.string(), z.unknown()),
  delivery: z.string().min(1).max(128).optional(),
});

export const app: Application = express();

// Guardamos el body crudo para verificar el HMAC sin re-serializar.
app.use(
  express.json({
    limit: '1mb',
    verify: (req: Request, _res: Response, buf: Buffer): void => {
      (req as RawBodyRequest).rawBody = buf;
    },
  }),
);

app.get('/', (_req: Request, res: Response): void => {
  res.json({
    name: 'api-demo webhook receiver',
    docs: '/openapi.json',
    health: '/health',
  });
});

app.get('/health', (_req: Request, res: Response): void => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/ready', (_req: Request, res: Response): void => {
  res.json({ ready: true });
});

app.get('/version', (_req: Request, res: Response): void => {
  res.json({
    sha: process.env.GIT_SHA ?? 'dev',
    builtAt: process.env.BUILD_AT ?? null,
    node: process.version,
  });
});

app.post('/api/webhooks', webhookRateLimiter, (req: Request, res: Response): void => {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'WEBHOOK_SECRET no configurado' });
    return;
  }
  const signature = req.get('X-Hub-Signature-256') ?? '';
  const rawBody = (req as RawBodyRequest).rawBody;
  if (!verifySignature(rawBody, signature, secret)) {
    res.status(401).json({ error: 'firma inválida' });
    return;
  }
  const parsed = webhookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'payload inválido', issues: parsed.error.issues });
    return;
  }
  const item = addEvent(parsed.data);
  res.status(202).json({ id: item.event.id, duplicate: item.duplicate });
});

app.get('/api/events', (req: Request, res: Response): void => {
  // req.query en Express 5 se trata como desconocido y se filtra en listEvents.
  res.json(listEvents({ type: req.query.type, limit: req.query.limit }));
});

app.get('/api/events/:id', (req: Request, res: Response): void => {
  const rawId = req.params.id;
  const item = getEvent(Array.isArray(rawId) ? (rawId[0] ?? '') : rawId);
  if (!item) {
    res.status(404).json({ error: 'no encontrado' });
    return;
  }
  res.json(item);
});

app.get('/openapi.json', (_req: Request, res: Response): void => {
  res.json({
    openapi: '3.0.0',
    info: { title: 'api-demo webhooks', version: '1.0.0' },
    paths: {
      '/health': { get: { summary: 'Salud', responses: { 200: { description: 'ok' } } } },
      '/version': { get: { summary: 'Versión y SHA', responses: { 200: { description: 'ok' } } } },
      '/api/webhooks': {
        post: { summary: 'Recibe webhook con HMAC', responses: { 202: { description: 'aceptado' } } },
      },
      '/api/events': { get: { summary: 'Lista eventos', responses: { 200: { description: 'ok' } } } },
    },
  });
});
