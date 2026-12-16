import test from 'node:test';
import assert from 'node:assert/strict';
import { addEvent, clearEvents, getEvent, listEvents } from '../src/store.ts';

test('addEvent guarda con id, fecha y delivery null por defecto', (): void => {
  clearEvents();
  const item = addEvent({ event: 'push', payload: { ref: 'main' } });
  assert.ok(item.id);
  assert.equal(item.delivery, null);
  assert.ok(item.receivedAt);
  assert.equal(getEvent(item.id)?.event, 'push');
});

test('addEvent conserva delivery cuando viene', (): void => {
  clearEvents();
  const item = addEvent({ event: 'ping', payload: {}, delivery: 'd-1' });
  assert.equal(item.delivery, 'd-1');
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
