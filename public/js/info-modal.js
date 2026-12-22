import { INFO_CONTENT } from './info-content.js';

/** Modal nativo de ayuda: cada botón [data-info] abre la explicación de su campo. */
export function initInfoModal() {
  const dialog = document.getElementById('info-modal');
  const titleEl = document.getElementById('info-title');
  const bodyEl = document.getElementById('info-body');
  const closeBtn = document.getElementById('info-close');

  function open(key) {
    const entry = INFO_CONTENT[key];
    if (!entry) return;
    titleEl.textContent = entry.title;
    bodyEl.textContent = '';
    for (const text of entry.paragraphs) {
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      bodyEl.appendChild(paragraph);
    }
    dialog.showModal();
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  document.querySelectorAll('[data-info]').forEach((button) => {
    button.addEventListener('click', () => open(button.dataset.info));
  });
  closeBtn.addEventListener('click', close);
  dialog.addEventListener('click', (event) => {
    // Click en el backdrop (fuera del contenido) cierra el modal.
    if (event.target === dialog) close();
  });
}
