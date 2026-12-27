/**
 * Accessible Modal & Confirmation Dialog Component
 * Handles Escape key, backdrop click, and restoring focus.
 */

import { escapeHTML } from '../utils/dom.js';
import { iconMarkup } from './icons.js';

let activeBackdrop = null;
let lastFocused = null;

function closeModal(result = false, resolve = null) {
  if (!activeBackdrop) return;
  const target = activeBackdrop;
  activeBackdrop = null;
  target.classList.remove('is-open');
  document.removeEventListener('keydown', handleKey);
  setTimeout(() => {
    target.remove();
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
      lastFocused = null;
    }
  }, 180);
  if (resolve) resolve(result);
}

let currentResolve = null;

function handleKey(event) {
  if (event.key === 'Escape') {
    closeModal(false, currentResolve);
  }
}

export function showConfirmDialog({
  title = 'ยืนยันการดำเนินการ',
  message = '',
  confirmText = 'ยืนยัน',
  cancelText = 'ยกเลิก',
  tone = 'primary', // primary | danger | warning
} = {}) {
  if (activeBackdrop) closeModal(false, currentResolve);
  lastFocused = document.activeElement;

  return new Promise((resolve) => {
    currentResolve = resolve;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="vl-modal-title" aria-describedby="vl-modal-desc">
        <div class="modal__header">
          <h3 class="modal__title" id="vl-modal-title">${escapeHTML(title)}</h3>
          <button type="button" class="btn btn-ghost btn-icon" data-modal-cancel aria-label="ปิดหน้าต่าง">
            ${iconMarkup('close')}
          </button>
        </div>
        <div class="modal__body" id="vl-modal-desc">${escapeHTML(message)}</div>
        <div class="modal__footer">
          <button type="button" class="btn btn-secondary" data-modal-cancel>${escapeHTML(cancelText)}</button>
          <button type="button" class="btn btn-${tone === 'danger' ? 'danger' : tone === 'warning' ? 'warning' : 'primary'}" data-modal-confirm>
            ${escapeHTML(confirmText)}
          </button>
        </div>
      </div>
    `;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(false, resolve);
    });
    backdrop.querySelectorAll('[data-modal-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(false, resolve));
    });
    backdrop.querySelector('[data-modal-confirm]').addEventListener('click', () => {
      closeModal(true, resolve);
    });

    document.body.append(backdrop);
    activeBackdrop = backdrop;
    document.addEventListener('keydown', handleKey);
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      backdrop.querySelector('[data-modal-confirm]')?.focus();
    });
  });
}

export function showInfoDialog({ title, message, okText = 'รับทราบ' }) {
  if (activeBackdrop) closeModal(false, currentResolve);
  lastFocused = document.activeElement;

  return new Promise((resolve) => {
    currentResolve = resolve;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="vl-modal-title" aria-describedby="vl-modal-desc">
        <div class="modal__header">
          <h3 class="modal__title" id="vl-modal-title">${escapeHTML(title)}</h3>
          <button type="button" class="btn btn-ghost btn-icon" data-modal-close aria-label="ปิดหน้าต่าง">
            ${iconMarkup('close')}
          </button>
        </div>
        <div class="modal__body" id="vl-modal-desc">${escapeHTML(message)}</div>
        <div class="modal__footer">
          <button type="button" class="btn btn-primary" data-modal-close>${escapeHTML(okText)}</button>
        </div>
      </div>
    `;
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(true, resolve);
    });
    backdrop.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(true, resolve));
    });

    document.body.append(backdrop);
    activeBackdrop = backdrop;
    document.addEventListener('keydown', handleKey);
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      backdrop.querySelector('[data-modal-close]')?.focus();
    });
  });
}
