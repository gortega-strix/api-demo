import crypto from 'node:crypto';

export interface WebhookPayload {
  event: string;
  payload: Record<string, unknown>;
  delivery?: string;
}

export interface WebhookEvent {
  id: string;
  event: string;
  payload: Record<string, unknown>;
  delivery: string | null;
  receivedAt: string;
}

const MAX_EVENTS = 100;
const events: WebhookEvent[] = [];

export function addEvent(input: WebhookPayload): WebhookEvent {
  const item: WebhookEvent = {
    id: crypto.randomUUID(),
    event: input.event,
    payload: input.payload,
    delivery: input.delivery ?? null,
    receivedAt: new Date().toISOString(),
  };
  events.unshift(item);
  if (events.length > MAX_EVENTS) events.length = MAX_EVENTS;
  return item;
}

export interface EventFilter {
  type?: unknown;
  limit?: unknown;
}

export function listEvents(filter: EventFilter = {}): { count: number; events: WebhookEvent[] } {
  const wanted = typeof filter.type === 'string' ? filter.type : undefined;
  const n = Math.min(Math.max(Number(filter.limit) || 20, 1), 100);
  const filtered = wanted ? events.filter((e) => e.event === wanted) : events;
  return { count: filtered.length, events: filtered.slice(0, n) };
}

export function getEvent(id: string): WebhookEvent | null {
  return events.find((e) => e.id === id) ?? null;
}

export function clearEvents(): void {
  events.length = 0;
}
