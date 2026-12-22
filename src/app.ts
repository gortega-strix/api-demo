import express, { type Application, type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';
import { z } from 'zod';
import { httpLogger, logger } from './logger.ts';
import { metricsMiddleware, metricsText, registry, webhookResults } from './metrics.ts';
import { openApiDocument } from './openapi.ts';
import { webhookRateLimiter } from './rateLimit.ts';
import { addEvent, clearEvents, getEvent, listEvents, ping } from './store.ts';
import { verifySignature } from './verify.ts';

const publicDir = fileURLToPath(new URL('../public', import.meta.url));
const DASHBOARD_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'";

/** Request con el body crudo capturado para verificar el HMAC. */
interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

const webhookSchema = z.object({
  event: z.string().min(1).max(64),
  payload: z.record(z.string(), z.unknown()),
  delivery: z.string().min(1).max(128).optional(),
});

export const app: Application = express();
app.disable('x-powered-by');

// Logs estructurados con request id + métricas.
app.use(httpLogger);
app.use(metricsMiddleware);

// Headers de seguridad básicos + estáticos del front (/styles, /js).
app.use((_req: Request, res: Response, next: NextFunction): void => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use(express.static(publicDir, { index: false, etag: true, maxAge: '5m' }));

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
  res.setHeader('Content-Security-Policy', DASHBOARD_CSP);
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.get('/health', (_req: Request, res: Response): void => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/ready', (_req: Request, res: Response): void => {
  try {
    ping();
    res.json({ ready: true, checks: { database: 'ok' } });
  } catch (err) {
    logger.error({ err }, 'database check failed');
    res.status(503).json({ ready: false, checks: { database: 'fail' } });
  }
});

app.get('/metrics', async (_req: Request, res: Response): Promise<void> => {
  res.setHeader('Content-Type', registry.contentType);
  res.send(await metricsText());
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
    webhookResults.inc({ result: 'not_configured' });
    res.status(500).json({ error: 'WEBHOOK_SECRET no configurado' });
    return;
  }
  const signature = req.get('X-Hub-Signature-256') ?? '';
  const rawBody = (req as RawBodyRequest).rawBody;
  if (!verifySignature(rawBody, signature, secret)) {
    webhookResults.inc({ result: 'invalid_signature' });
    res.status(401).json({ error: 'firma inválida' });
    return;
  }
  const parsed = webhookSchema.safeParse(req.body);
  if (!parsed.success) {
    webhookResults.inc({ result: 'invalid_payload' });
    res.status(400).json({ error: 'payload inválido', issues: parsed.error.issues });
    return;
  }
  const item = addEvent(parsed.data);
  webhookResults.inc({ result: item.duplicate ? 'duplicate' : 'accepted' });
  res.status(202).json({ id: item.event.id, duplicate: item.duplicate });
});

app.get('/api/events', (req: Request, res: Response): void => {
  res.json(listEvents({ type: req.query.type, limit: req.query.limit }));
});

app.delete('/api/events', (_req: Request, res: Response): void => {
  res.json({ deleted: clearEvents() });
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
  res.json(openApiDocument);
});
