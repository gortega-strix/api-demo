import { initConsolePanel } from './console-panel.js';
import { initEventsPanel } from './events-panel.js';
import { initOpsPanel } from './ops-panel.js';

const ops = initOpsPanel();
const events = initEventsPanel({ onCleared: () => ops.check() });

initConsolePanel({
  onSent: () => {
    events.loadEvents();
    ops.check();
  },
});

events.loadEvents();
ops.check();
setInterval(events.loadEvents, 15000);
