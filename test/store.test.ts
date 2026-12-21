import './helpers/env.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  addEvent,
  clearEvents,
  closeStore,
  getEvent,
  listEvents,
  ping,
} from '../src/store.ts';

test('addEvent guarda con id, fecha y delivery null por defecto', (): void => {
  clearEvents();
  const { event, duplicate } = addEvent({ event: 'push', payload: { ref: 'main' } });
  assert.equal(duplicate, false);
  assert.ok(event.id);
  assert.equal(event.delivery, null);
  assert.ok(event.receivedAt);
  assert.equal(getEvent(event.id)?.event, 'push');
});

test('addEvent conserva delivery cuando viene', (): void => {
  clearEvents();
  const { event } = addEvent({ event: 'ping', payload: {}, delivery: 'd-1' });
  assert.equal(event.delivery, 'd-1');
});

test('addEvent deduplica por delivery: devuelve el existente sin duplicar', (): void => {
  clearEvents();
  const first = addEvent({ event: 'push', payload: { a: 1 }, delivery: 'dup-1' });
  const second = addEvent({ event: 'push', payload: { a: 2 }, delivery: 'dup-1' });
  assert.equal(first.duplicate, false);
  assert.equal(second.duplicate, true);
  assert.equal(second.event.id, first.event.id);
  assert.equal(second.event.payload.a, 1);
  assert.equal(listEvents().count, 1);
});

test('deliveries distintas y null no deduplican', (): void => {
  clearEvents();
  addEvent({ event: 'push', payload: {} });
  addEvent({ event: 'push', payload: {} });
  addEvent({ event: 'push', payload: {}, delivery: 'a' });
  addEvent({ event: 'push', payload: {}, delivery: 'b' });
  assert.equal(listEvents().count, 4);
});

test('el store capa en 100 eventos (los más nuevos primero)', (): void => {
  clearEvents();
  for (let i = 0; i < 105; i++) {
    addEvent({ event: `e-${i}`, payload: { i } });
  }
  const all = listEvents({ limit: 100 });
  assert.equal(all.count, 100);
  assert.equal(all.events[0].event, 'e-104');
  assert.equal(all.events[99].event, 'e-5');
});

test('listEvents filtra por tipo', (): void => {
  clearEvents();
  addEvent({ event: 'push', payload: {} });
  addEvent({ event: 'ping', payload: {} });
  assert.equal(listEvents({ type: 'push' }).count, 1);
  assert.equal(listEvents({ type: 'inexistente' }).count, 0);
});

test('listEvents normaliza limit inválido o fuera de rango', (): void => {
  clearEvents();
  addEvent({ event: 'push', payload: {} });
  assert.equal(listEvents({ limit: 'abc' }).events.length, 1);
  assert.equal(listEvents({ limit: '0' }).events.length, 1);
  assert.equal(listEvents({ limit: 200 }).events.length, 1);
  assert.equal(listEvents({ limit: -5 }).events.length, 1);
  assert.equal(listEvents({ limit: 1 }).events.length, 1);
});

test('getEvent devuelve null para id desconocido y clearEvents vacía', (): void => {
  clearEvents();
  assert.equal(getEvent('no-existe'), null);
  addEvent({ event: 'push', payload: {} });
  assert.equal(listEvents().count, 1);
  clearEvents();
  assert.equal(listEvents().count, 0);
});

test('ping responde true con la base disponible', (): void => {
  assert.equal(ping(), true);
});

test('persistencia: los eventos sobreviven al cierre y reapertura de la DB', (): void => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-demo-db-'));
  const dbPath = path.join(dir, 'events.db');
  const previous = process.env.DATABASE_PATH;

  try {
    closeStore();
    process.env.DATABASE_PATH = dbPath;
    clearEvents();
    const { event } = addEvent({ event: 'push', payload: { ref: 'main' }, delivery: 'p-1' });
    closeStore();

    // Reabre desde el archivo en disco
    const after = listEvents();
    assert.equal(after.count, 1);
    assert.equal(after.events[0].id, event.id);
    assert.equal(after.events[0].delivery, 'p-1');
    assert.equal(ping(), true);
  } finally {
    closeStore();
    process.env.DATABASE_PATH = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
