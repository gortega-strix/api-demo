import { fetchServiceStatus } from './api.js';

export function initOpsPanel() {
  const out = document.getElementById('ops-out');
  const button = document.getElementById('ops-refresh');

  async function check() {
    button.disabled = true;
    try {
      const lines = await fetchServiceStatus();
      out.textContent = lines.join('\n');
    } finally {
      button.disabled = false;
    }
  }

  button.addEventListener('click', check);
  return { check };
}
