import { initAppShell } from '../components/shell.js';
import { showInfoDialog } from '../components/modal.js';
import { qs, qsa } from '../utils/dom.js';

initAppShell({
  section: document.body.dataset.section || 'admin',
  activeId: document.body.dataset.navActive || '',
  pageTitle: document.body.dataset.pageTitle || 'VOLLEYBALL LIVE',
});

qsa('[data-phase-gate]').forEach((btn) => {
  btn.addEventListener('click', () => {
    showInfoDialog({
      title: btn.dataset.gateTitle || 'โมดูลยังไม่เชื่อมต่อ Backend',
      message: btn.dataset.phaseGate,
    });
  });
});

qs('#btn-toggle-skeleton')?.addEventListener('click', (e) => {
  const btn = e.currentTarget;
  const active = btn.getAttribute('aria-pressed') === 'true';
  btn.setAttribute('aria-pressed', active ? 'false' : 'true');
  qsa('[data-skeleton-target]').forEach((el) => el.classList.toggle('is-skeleton', !active));
});
