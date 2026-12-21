import type { NextFunction, Request, Response } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 60_000;
const buckets = new Map<string, Bucket>();

export function resetRateLimits(): void {
  buckets.clear();
}

/**
 * Rate limit fijo por IP para el endpoint de webhooks.
 * Límite configurable con WEBHOOK_RATE_LIMIT (default 120 por minuto).
 */
export function webhookRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const max = Number(process.env.WEBHOOK_RATE_LIMIT ?? 120);
  if (!Number.isFinite(max) || max <= 0) {
    next();
    return;
  }
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > max) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    res.status(429).json({ error: 'demasiadas solicitudes' });
    return;
  }
  next();
}
