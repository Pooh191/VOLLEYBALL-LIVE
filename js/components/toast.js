/**
 * Accessible Toast Notification Manager (aria-live)
 */

import { escapeHTML } from '../utils/dom.js';
import { iconMarkup } from './icons.js';

let container = null;

function ensureContainer() {
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', 'การแจ้งเตือนระบบ');
    container.setAttribute('aria-live', 'polite');
    document.body.append(container);
  }
  return container;
}

const ICONS = {
  success: 'check',
  warning: 'warning',
  danger: 'warning',
  info: 'info',
};

export function showToast({ title = 'แจ้งเตือน', message = '', type = 'info', duration = 3800 } = {}) {
  const host = ensureContainer();
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', type === 'danger' ? 'alert' : 'status');
  toast.innerHTML = `
    ${iconMarkup(ICONS[type] || 'info')}
    <div class="toast__body">
      <div class="toast__title">${escapeHTML(title)}</div>
      ${message ? `<div>${escapeHTML(message)}</div>` : ''}
    </div>
    <button type="button" class="toast__close" aria-label="ปิดการแจ้งเตือน">${iconMarkup('close')}</button>
  `;

  const remove = () => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(16px)';
    toast.style.transition = 'opacity 160ms ease, transform 160ms ease';
    setTimeout(() => toast.remove(), 170);
  };

  toast.querySelector('.toast__close').addEventListener('click', remove);
  host.append(toast);

  if (duration > 0) {
    setTimeout(remove, duration);
  }
  return toast;
}
