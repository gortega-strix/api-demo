import { deleteAllEvents, fetchEvent, fetchEvents } from './api.js';

function formatTime(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

export function initEventsPanel({ onCleared } = {}) {
  const el = (id) => document.getElementById(id);
  const listEl = el('list');
  const countEl = el('count');
  const statusEl = el('list-status');
  const detailEl = el('detail');
  const filterType = el('filter-type');
  const filterLimit = el('filter-limit');
  const state = { selectedId: null };

  function renderList(events) {
    listEl.textContent = '';
    if (events.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No hay eventos guardados. Firmá y enviá un webhook desde la consola.';
      listEl.appendChild(empty);
      return;
    }
    for (const ev of events) {
      const li = document.createElement('li');
      if (ev.id === state.selectedId) li.classList.add('selected');
      li.dataset.id = ev.id;

      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = ev.event;

      const meta = document.createElement('span');
      meta.className = 'evmeta';
      meta.textContent = ev.id.slice(0, 8) + (ev.delivery ? ' · delivery ' + ev.delivery : '');

      const time = document.createElement('span');
      time.className = 'evmeta';
      time.textContent = formatTime(ev.receivedAt);

      li.append(badge, meta, time);
      li.addEventListener('click', () => showEvent(ev.id));
      listEl.appendChild(li);
    }
  }

  async function loadEvents() {
    try {
      const data = await fetchEvents({ type: filterType.value.trim(), limit: filterLimit.value });
      countEl.textContent = data.count + (data.count === 1 ? ' evento' : ' eventos');
      statusEl.textContent = '';
      renderList(data.events);
    } catch (err) {
      statusEl.className = 'status-line err-text';
      statusEl.textContent = 'No se pudo cargar /api/events: ' + (err.message || err);
    }
  }

  async function showEvent(id) {
    state.selectedId = id;
    try {
      const data = await fetchEvent(id);
      detailEl.textContent = JSON.stringify(data, null, 2);
    } catch (err) {
      detailEl.textContent = 'Error al cargar el evento: ' + (err.message || err);
    }
    loadEvents();
  }

  async function clearAll() {
    try {
      const data = await deleteAllEvents();
      state.selectedId = null;
      detailEl.textContent = 'Se borraron ' + data.deleted + ' evento(s).';
      await loadEvents();
      if (onCleared) onCleared();
    } catch (err) {
      statusEl.className = 'status-line err-text';
      statusEl.textContent = 'No se pudo borrar: ' + (err.message || err);
    }
  }

  el('refresh').addEventListener('click', loadEvents);
  el('clear-events').addEventListener('click', clearAll);
  filterType.addEventListener('change', loadEvents);
  filterLimit.addEventListener('change', loadEvents);

  return { loadEvents };
}
