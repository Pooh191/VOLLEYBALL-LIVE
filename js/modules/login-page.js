import { ROLES } from '../core/config.js';
import { initTheme, toggleColorMode } from '../core/theme.js';
import {
  mapAuthError,
  registerAccount,
  sendResetPassword,
  signInWithEmail,
  subscribeAuth,
} from '../services/auth-service.js';
import { iconMarkup } from '../components/icons.js';
import { showToast } from '../components/toast.js';
import { escapeHTML, qs, qsa, resolvePath } from '../utils/dom.js';
import { renderFirebaseNotice } from '../utils/setup-banner.js';

const prefs = initTheme();
renderFirebaseNotice(qs('#auth-setup-notice'));

const roleGrid = qs('#auth-role-list');
if (roleGrid) {
  roleGrid.innerHTML = ROLES.map(
    (r) => `<div class="auth-role-chip">${iconMarkup('shield')}<span><strong>${escapeHTML(r.label)}</strong></span></div>`
  ).join('');
}

const themeBtn = qs('#btn-login-theme');
const syncBtn = (mode) => {
  if (!themeBtn) return;
  themeBtn.innerHTML = iconMarkup(mode === 'light' ? 'moon' : 'sun');
};
syncBtn(prefs.mode);
themeBtn?.addEventListener('click', () => syncBtn(toggleColorMode()));

// Redirect if already signed in
subscribeAuth(({ user }) => {
  if (user) {
    showToast({ title: 'เข้าสู่ระบบอยู่แล้ว', message: user.email, type: 'success', duration: 1800 });
  }
});

// Password visibility toggle
const pwInput = qs('#login-password');
const togglePwBtn = qs('#btn-toggle-password');
togglePwBtn?.addEventListener('click', () => {
  const isHidden = pwInput.type === 'password';
  pwInput.type = isHidden ? 'text' : 'password';
  togglePwBtn.innerHTML = iconMarkup(isHidden ? 'eyeOff' : 'eye');
});

const loginForm = qs('#login-form');
const registerForm = qs('#register-form');
const resetForm = qs('#reset-form');
const authTabs = qs('#auth-tabs');
const cardTitle = qs('#auth-card-title');

function switchTab(mode) {
  loginForm.hidden = mode !== 'login';
  registerForm.hidden = mode !== 'register';
  resetForm.hidden = mode !== 'reset';
  authTabs.hidden = mode === 'reset';
  qsa('[data-auth-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.authTab === mode ? 'true' : 'false'));
  cardTitle.textContent =
    mode === 'register' ? 'สมัครบัญชีผู้ใช้ใหม่' : mode === 'reset' ? 'รีเซ็ตรหัสผ่าน' : 'เข้าสู่ระบบ VOLLEYBALL LIVE';
}

qsa('[data-auth-tab]').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.authTab)));
qs('#btn-open-reset')?.addEventListener('click', () => switchTab('reset'));
qs('#btn-back-login')?.addEventListener('click', () => switchTab('login'));

function setFieldError(id, msg) {
  const el = qs(`#${id}`);
  if (!el) return;
  el.classList.toggle('is-invalid', Boolean(msg));
  const e = el.querySelector('.field__error');
  if (e) e.textContent = msg || '';
}

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());

loginForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = qs('#login-email').value.trim();
  const password = pwInput.value;
  let ok = true;
  setFieldError('field-email', isEmail(email) ? '' : 'กรุณากรอกอีเมลให้ถูกต้อง');
  if (!isEmail(email)) ok = false;
  setFieldError('field-password', password.length >= 6 ? '' : 'รหัสผ่านอย่างน้อย 6 ตัวอักษร');
  if (password.length < 6) ok = false;
  if (!ok) return;

  const btn = qs('#btn-login-submit');
  btn.disabled = true;
  btn.textContent = 'กำลังเข้าสู่ระบบ...';
  try {
    await signInWithEmail(email, password);
    showToast({ title: 'เข้าสู่ระบบสำเร็จ', type: 'success' });
    setTimeout(() => {
      window.location.href = resolvePath('admin/dashboard.html');
    }, 500);
  } catch (err) {
    showToast({ title: 'เข้าสู่ระบบไม่สำเร็จ', message: mapAuthError(err), type: 'danger', duration: 5000 });
  } finally {
    btn.disabled = false;
    btn.textContent = 'เข้าสู่ระบบ';
  }
});

registerForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const displayName = qs('#reg-name').value.trim();
  const email = qs('#reg-email').value.trim();
  const password = qs('#reg-password').value;
  let ok = true;
  setFieldError('field-reg-name', displayName ? '' : 'กรุณากรอกชื่อ');
  if (!displayName) ok = false;
  setFieldError('field-reg-email', isEmail(email) ? '' : 'กรุณากรอกอีเมลให้ถูกต้อง');
  if (!isEmail(email)) ok = false;
  setFieldError('field-reg-password', password.length >= 6 ? '' : 'รหัสผ่านอย่างน้อย 6 ตัวอักษร');
  if (password.length < 6) ok = false;
  if (!ok) return;

  const btn = qs('#btn-register-submit');
  btn.disabled = true;
  btn.textContent = 'กำลังสร้างบัญชี...';
  try {
    await registerAccount({ email, password, displayName });
    showToast({
      title: 'สร้างบัญชีสำเร็จ',
      message: 'สิทธิ์เริ่มต้นคือ viewer (ปรับเป็น super_admin ได้ใน Firestore Console)',
      type: 'success',
      duration: 5000,
    });
    setTimeout(() => {
      window.location.href = resolvePath('admin/dashboard.html');
    }, 800);
  } catch (err) {
    showToast({ title: 'สมัครไม่สำเร็จ', message: mapAuthError(err), type: 'danger', duration: 5000 });
  } finally {
    btn.disabled = false;
    btn.textContent = 'สร้างบัญชีผู้ใช้';
  }
});

resetForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = qs('#reset-email').value.trim();
  if (!isEmail(email)) {
    setFieldError('field-reset-email', 'กรุณากรอกอีเมลที่ถูกต้อง');
    return;
  }
  setFieldError('field-reset-email', '');
  const btn = qs('#btn-reset-submit');
  btn.disabled = true;
  try {
    await sendResetPassword(email);
    showToast({ title: 'ส่งอีเมลรีเซ็ตรหัสผ่านแล้ว', message: email, type: 'success' });
    switchTab('login');
  } catch (err) {
    showToast({ title: 'ส่งลิงก์ไม่สำเร็จ', message: mapAuthError(err), type: 'danger' });
  } finally {
    btn.disabled = false;
  }
});
