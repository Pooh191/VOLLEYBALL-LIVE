/**
 * Shared Application Shell Hydrator (Firebase Auth-aware, Live Branding Sync)
 */

import { APP_CONFIG, getRoleLabel } from '../core/config.js';
import { isFirebaseConfigured } from '../core/firebase-config.js';
import { ADMIN_NAV_GROUPS, CONTROL_NAV_GROUPS, PUBLIC_NAV_ITEMS } from '../core/navigation.js';
import { initTheme, loadPreferences, savePreferences, toggleColorMode, toggleStudentMode } from '../core/theme.js';
import { signOutUser, subscribeAuth } from '../services/auth-service.js';
import { subscribeDocument } from '../services/db-service.js';
import { escapeHTML, qs, resolvePath } from '../utils/dom.js';
import { renderFirebaseNotice } from '../utils/setup-banner.js';
import { iconMarkup } from './icons.js';
import { showConfirmDialog } from './modal.js';
import { showToast } from './toast.js';

function renderBrandLockup() {
  return `
    <a class="brand-lockup" href="${resolvePath('index.html')}" aria-label="VOLLEYBALL LIVE หน้าแรก">
      <img src="${resolvePath('assets/logos/volleyball-live-mark.svg')}" alt="" width="36" height="36" />
      <span class="brand-lockup__text">
        <span class="brand-lockup__title">${APP_CONFIG.appName}</span>
        <span class="brand-lockup__sub">ระบบถ่ายทอดสดวอลเลย์บอล</span>
      </span>
    </a>
  `;
}

function updateThemeButton(btn, mode) {
  if (!btn) return;
  btn.innerHTML = iconMarkup(mode === 'light' ? 'moon' : 'sun');
  btn.setAttribute('aria-label', mode === 'light' ? 'สลับเป็นโหมดมืด' : 'สลับเป็นโหมดสว่าง');
  btn.title = mode === 'light' ? 'โหมดมืด (Broadcast Slate)' : 'โหมดสว่าง (Studio Daylight)';
}

function applyCloudBranding() {
  if (!isFirebaseConfigured()) return;
  subscribeDocument('systemSettings', 'branding', (doc) => {
    if (!doc) return;
    const root = document.documentElement;
    if (doc.primary) root.style.setProperty('--brand-primary', doc.primary);
    if (doc.secondary) root.style.setProperty('--brand-secondary', doc.secondary);
    if (doc.accent) root.style.setProperty('--brand-accent', doc.accent);
    if (doc.teamA) root.style.setProperty('--team-a-color', doc.teamA);
    if (doc.teamB) root.style.setProperty('--team-b-color', doc.teamB);
  });
}

export function initAppShell({ section = 'admin', activeId = '', pageTitle = '' } = {}) {
  const prefs = initTheme();
  const configured = isFirebaseConfigured();
  const shell = qs('.app-shell');
  const sidebar = qs('#app-sidebar');
  const topbar = qs('#app-topbar');
  const main = qs('.page-content');

  if (shell && prefs.sidebarCollapsed) shell.classList.add('is-collapsed');

  const groups = section === 'control' ? CONTROL_NAV_GROUPS : ADMIN_NAV_GROUPS;

  if (sidebar) {
    sidebar.innerHTML = `
      <div class="sidebar__header">
        ${renderBrandLockup()}
        <button type="button" class="btn btn-ghost btn-icon desktop-collapse-btn" id="btn-sidebar-collapse" aria-label="ย่อหรือขยายแถบเมนู">
          ${iconMarkup('sidebar')}
        </button>
        <button type="button" class="btn btn-ghost btn-icon mobile-menu-btn" id="btn-sidebar-close" aria-label="ปิดเมนู">
          ${iconMarkup('close')}
        </button>
      </div>
      <nav class="sidebar__nav" aria-label="${section === 'control' ? 'เมนูควบคุมการถ่ายทอดสด' : 'เมนูผู้ดูแลระบบ'}">
        ${groups
          .map(
            (group) => `
          <div>
            <div class="nav-group__label">${escapeHTML(group.label)}</div>
            <ul class="nav-list">
              ${group.items
                .map(
                  (item) => `
                <li>
                  <a class="nav-link ${item.id === activeId ? 'is-active' : ''}" href="${resolvePath(item.path)}" ${item.id === activeId ? 'aria-current="page"' : ''}>
                    ${iconMarkup(item.icon)}
                    <span class="nav-link__text">${escapeHTML(item.label)}</span>
                  </a>
                </li>
              `
                )
                .join('')}
            </ul>
          </div>
        `
          )
          .join('')}
      </nav>
      <div class="sidebar__footer">
        <div class="flex items-center justify-between gap-2">
          <span class="badge ${configured ? 'badge--ready' : 'badge--warning'}">${configured ? 'เชื่อมต่อแล้ว' : 'รอตั้งค่า'}</span>
          <span class="sidebar__footer-text" id="sidebar-role-label">ผู้เยี่ยมชม</span>
        </div>
        <a href="${resolvePath('documentation/FIREBASE_SETUP_TH.md')}" target="_blank" rel="noopener" class="sidebar__footer-text auth-link">คู่มือเชื่อมต่อ Firebase</a>
      </div>
    `;
  }

  let backdrop = qs('#sidebar-backdrop');
  if (!backdrop && sidebar) {
    backdrop = document.createElement('div');
    backdrop.id = 'sidebar-backdrop';
    backdrop.className = 'sidebar-backdrop';
    document.body.append(backdrop);
  }

  if (topbar) {
    topbar.innerHTML = `
      <div class="topbar__left">
        <button type="button" class="btn btn-ghost btn-icon mobile-menu-btn" id="btn-mobile-menu" aria-label="เปิดเมนูนำทาง" aria-expanded="false" aria-controls="app-sidebar">
          ${iconMarkup('menu')}
        </button>
        <span class="topbar__title">${escapeHTML(pageTitle || APP_CONFIG.appName)}</span>
      </div>
      <div class="topbar__right">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-student-mode" aria-pressed="${prefs.studentMode ? 'true' : 'false'}">
          ${iconMarkup('graduation')}
          <span class="topbar__env-text">โหมดนักเรียน</span>
        </button>
        <button type="button" class="btn btn-ghost btn-icon" id="btn-theme-toggle"></button>
        <span class="topbar__divider" aria-hidden="true"></span>
        <div id="topbar-auth-slot">
          <a href="${resolvePath('login.html')}" class="profile-chip">
            <span class="profile-chip__avatar">${iconMarkup('user')}</span>
            <span class="profile-chip__name">เข้าสู่ระบบ</span>
          </a>
        </div>
      </div>
    `;
  }

  if (main) renderFirebaseNotice(main);
  applyCloudBranding();

  // Live Auth header state
  subscribeAuth(({ user, profile, error }) => {
    const slot = qs('#topbar-auth-slot');
    const roleLabel = qs('#sidebar-role-label');
    if (error && main) {
      const errBox = document.createElement('div');
      errBox.className = 'alert alert--danger';
      errBox.innerHTML = `<div class="alert__content"><strong>เชื่อมต่อ Firebase ไม่สำเร็จ:</strong> ${escapeHTML(error)}</div>`;
      main.prepend(errBox);
    }
    if (profile?.loadError && main) {
      const errBox = document.createElement('div');
      errBox.className = 'alert alert--warning';
      errBox.innerHTML = `<div class="alert__content"><strong>อ่าน/สร้างข้อมูลผู้ใช้ใน Firestore ไม่ได้:</strong> ${escapeHTML(profile.loadError)}</div>`;
      main.prepend(errBox);
    }
    const roleText = user ? getRoleLabel(profile?.role || 'viewer') : 'ผู้เยี่ยมชม';
    if (roleLabel) roleLabel.textContent = roleText;
    if (!slot) return;

    if (user) {
      const name = profile?.displayName || user.displayName || user.email;
      slot.innerHTML = `
        <div class="flex items-center gap-2">
          <span class="profile-chip" title="${escapeHTML(user.email || '')}">
            <span class="profile-chip__avatar">${iconMarkup('user')}</span>
            <span class="profile-chip__name">${escapeHTML(name)} <span class="badge badge--phase" style="margin-left:4px;">${escapeHTML(roleText)}</span></span>
          </span>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-sign-out">ออก</button>
        </div>
      `;
      qs('#btn-sign-out')?.addEventListener('click', async () => {
        const ok = await showConfirmDialog({
          title: 'ออกจากระบบ?',
          message: 'ต้องการออกจากบัญชีผู้ใช้ปัจจุบันหรือไม่',
          confirmText: 'ออกจากระบบ',
          tone: 'warning',
        });
        if (!ok) return;
        await signOutUser();
        showToast({ title: 'ออกจากระบบแล้ว', type: 'info' });
        window.location.href = resolvePath('login.html');
      });
    } else {
      slot.innerHTML = `
        <a href="${resolvePath('login.html')}" class="profile-chip">
          <span class="profile-chip__avatar">${iconMarkup('user')}</span>
          <span class="profile-chip__name">เข้าสู่ระบบ</span>
        </a>
      `;
    }
  });

  const themeBtn = qs('#btn-theme-toggle');
  updateThemeButton(themeBtn, prefs.mode);
  themeBtn?.addEventListener('click', () => {
    const mode = toggleColorMode();
    updateThemeButton(themeBtn, mode);
  });

  const studentBtn = qs('#btn-student-mode');
  const syncStudentBtn = (enabled) => {
    if (!studentBtn) return;
    studentBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    studentBtn.classList.toggle('btn-primary', enabled);
    studentBtn.classList.toggle('btn-secondary', !enabled);
  };
  syncStudentBtn(prefs.studentMode);
  studentBtn?.addEventListener('click', () => {
    const enabled = toggleStudentMode();
    syncStudentBtn(enabled);
    showToast({
      title: enabled ? 'เปิด Student Mode แล้ว' : 'ปิด Student Mode แล้ว',
      message: enabled ? 'ขยายขนาดปุ่มและแสดงคำแนะนำภาษาไทย' : 'กลับสู่ขนาดมาตรฐาน',
      type: 'success',
      duration: 2000,
    });
  });

  qs('#btn-sidebar-collapse')?.addEventListener('click', () => {
    if (!shell) return;
    const collapsed = shell.classList.toggle('is-collapsed');
    const current = loadPreferences();
    current.sidebarCollapsed = collapsed;
    savePreferences(current);
  });

  const setDrawer = (open) => {
    sidebar?.classList.toggle('is-mobile-open', open);
    backdrop?.classList.toggle('is-open', open);
    qs('#btn-mobile-menu')?.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  qs('#btn-mobile-menu')?.addEventListener('click', () => setDrawer(true));
  qs('#btn-sidebar-close')?.addEventListener('click', () => setDrawer(false));
  backdrop?.addEventListener('click', () => setDrawer(false));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar?.classList.contains('is-mobile-open')) {
      setDrawer(false);
    }
  });
}

export function initPublicShell({ activeId = 'public-home' } = {}) {
  const prefs = initTheme();
  const header = qs('#public-header');
  const footer = qs('#public-footer');

  if (header) {
    header.innerHTML = `
      <div class="public-header__inner">
        ${renderBrandLockup()}
        <nav class="public-nav" aria-label="เมนูหลักเว็บไซต์สาธารณะ">
          ${PUBLIC_NAV_ITEMS.map(
            (item) => `
            <a class="public-nav__link ${item.id === activeId ? 'is-active' : ''}" href="${resolvePath(item.path)}" ${item.id === activeId ? 'aria-current="page"' : ''}>
              ${escapeHTML(item.label)}
            </a>
          `
          ).join('')}
        </nav>
        <div class="public-header__actions">
          <button type="button" class="btn btn-ghost btn-icon" id="btn-public-theme"></button>
          <a href="${resolvePath('login.html')}" class="btn btn-secondary btn-sm">เข้าสู่ระบบ</a>
          <button type="button" class="btn btn-ghost btn-icon public-mobile-toggle" id="btn-public-menu" aria-label="เปิดเมนู" aria-expanded="false" aria-controls="public-mobile-drawer">
            ${iconMarkup('menu')}
          </button>
        </div>
      </div>
      <div class="public-mobile-drawer" id="public-mobile-drawer">
        ${PUBLIC_NAV_ITEMS.map(
          (item) => `
          <a class="public-nav__link ${item.id === activeId ? 'is-active' : ''}" href="${resolvePath(item.path)}">
            ${escapeHTML(item.label)}
          </a>
        `
        ).join('')}
      </div>
    `;
  }

  if (footer) {
    footer.innerHTML = `
      <div class="public-footer__inner">
        <div>
          <strong>${APP_CONFIG.appName}</strong> — ${APP_CONFIG.appSubtitle}
        </div>
        <div class="flex items-center gap-3 flex-wrap">
          <a href="${resolvePath('index.html')}" class="auth-link">หน้าหลัก</a>
          <a href="${resolvePath('control/index.html')}" class="auth-link">แผงควบคุมถ่ายทอดสด</a>
          <a href="${resolvePath('admin/dashboard.html')}" class="auth-link">หน้าผู้ดูแลระบบ</a>
        </div>
      </div>
    `;
  }

  applyCloudBranding();

  const themeBtn = qs('#btn-public-theme');
  updateThemeButton(themeBtn, prefs.mode);
  themeBtn?.addEventListener('click', () => {
    const mode = toggleColorMode();
    updateThemeButton(themeBtn, mode);
  });

  const menuBtn = qs('#btn-public-menu');
  const drawer = qs('#public-mobile-drawer');
  menuBtn?.addEventListener('click', () => {
    const open = drawer?.classList.toggle('is-open');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
}
