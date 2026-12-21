import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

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

export interface AddEventResult {
  event: WebhookEvent;
  duplicate: boolean;
}

export interface EventFilter {
  type?: unknown;
  limit?: unknown;
}

const MAX_EVENTS = 100;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL,
  payload TEXT NOT NULL,
  delivery TEXT UNIQUE,
  received_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_webhook_events_event ON webhook_events(event);
CREATE INDEX IF NOT EXISTS idx_webhook_events_received ON webhook_events(received_at DESC);
`;

interface EventRow {
  id: string;
  event: string;
  payload: string;
  delivery: string | null;
  received_at: string;
}

let db: DatabaseSync | null = null;

function connection(): DatabaseSync {
  if (db) return db;
  const dbPath = process.env.DATABASE_PATH ?? 'data/events.db';
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const conn = new DatabaseSync(dbPath);
  conn.exec(SCHEMA);
  db = conn;
  return conn;
}

function toEvent(row: EventRow): WebhookEvent {
  return {
    id: row.id,
    event: row.event,
    payload: JSON.parse(row.payload) as Record<string, unknown>,
    delivery: row.delivery,
    receivedAt: row.received_at,
  };
}

export function addEvent(input: WebhookPayload): AddEventResult {
  const conn = connection();
  if (input.delivery) {
    const existing = conn.prepare('SELECT * FROM webhook_events WHERE delivery = ?').get(input.delivery) as unknown as
      | EventRow
      | undefined;
    if (existing) return { event: toEvent(existing), duplicate: true };
  }
  const item: WebhookEvent = {
    id: crypto.randomUUID(),
    event: input.event,
    payload: input.payload,
    delivery: input.delivery ?? null,
    receivedAt: new Date().toISOString(),
  };
  conn
    .prepare('INSERT INTO webhook_events (id, event, payload, delivery, received_at) VALUES (?, ?, ?, ?, ?)')
    .run(item.id, item.event, JSON.stringify(item.payload), item.delivery, item.receivedAt);
  conn
    .prepare(
      'DELETE FROM webhook_events WHERE id NOT IN (SELECT id FROM webhook_events ORDER BY received_at DESC, rowid DESC LIMIT ?)',
    )
    .run(MAX_EVENTS);
  return { event: item, duplicate: false };
}

export function listEvents(filter: EventFilter = {}): { count: number; events: WebhookEvent[] } {
  const conn = connection();
  const wanted = typeof filter.type === 'string' ? filter.type : undefined;
  const n = Math.min(Math.max(Number(filter.limit) || 20, 1), 100);
  const total = wanted
    ? (conn.prepare('SELECT COUNT(*) AS c FROM webhook_events WHERE event = ?').get(wanted) as unknown as { c: number })
        .c
    : (conn.prepare('SELECT COUNT(*) AS c FROM webhook_events').get() as unknown as { c: number }).c;
  const rows = wanted
    ? (conn
        .prepare('SELECT * FROM webhook_events WHERE event = ? ORDER BY received_at DESC, rowid DESC LIMIT ?')
        .all(wanted, n) as unknown as EventRow[])
    : (conn
        .prepare('SELECT * FROM webhook_events ORDER BY received_at DESC, rowid DESC LIMIT ?')
        .all(n) as unknown as EventRow[]);
  return { count: total, events: rows.map(toEvent) };
}

export function getEvent(id: string): WebhookEvent | null {
  const row = connection().prepare('SELECT * FROM webhook_events WHERE id = ?').get(id) as unknown as
    | EventRow
    | undefined;
  return row ? toEvent(row) : null;
}

export function clearEvents(): number {
  const result = connection().prepare('DELETE FROM webhook_events').run();
  return Number(result.changes);
}

export function ping(): boolean {
  connection().prepare('SELECT 1').get();
  return true;
}

export function closeStore(): void {
  if (db) {
    db.close();
    db = null;
  }
}
