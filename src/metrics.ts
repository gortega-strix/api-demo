import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import type { Request, Response, NextFunction } from 'express';

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const httpRequestsTotal = new Counter({
  name: 'api_demo_http_requests_total',
  help: 'Total de requests HTTP atendidos',
  labelNames: ['method', 'route', 'status'],
  registers: [registry],
});

export const httpRequestDuration = new Histogram({
  name: 'api_demo_http_request_duration_seconds',
  help: 'Duración de requests HTTP en segundos',
  labelNames: ['method', 'route', 'status'],
  registers: [registry],
});

export const webhookResults = new Counter({
  name: 'api_demo_webhooks_total',
  help: 'Requests de webhook por resultado',
  labelNames: ['result'],
  registers: [registry],
});

export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    const route = typeof req.route?.path === 'string' ? req.route.path : req.path;
    const labels = { method: req.method, route: String(route), status: String(res.statusCode) };
    httpRequestsTotal.inc(labels);
    end(labels);
  });
  next();
}

export async function metricsText(): Promise<string> {
  return registry.metrics();
}
