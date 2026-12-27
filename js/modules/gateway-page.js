import { isFirebaseConfigured } from '../core/firebase-config.js';
import { initTheme, toggleColorMode } from '../core/theme.js';
import { subscribeAuth } from '../services/auth-service.js';
import { iconMarkup } from '../components/icons.js';
import { qs } from '../utils/dom.js';

const prefs = initTheme();
const themeBtn = qs('#btn-gateway-theme');
const syncThemeBtn = (mode) => {
  if (!themeBtn) return;
  themeBtn.innerHTML = `${iconMarkup(mode === 'light' ? 'moon' : 'sun')}<span>${mode === 'light' ? 'โหมดมืด' : 'โหมดสว่าง'}</span>`;
};
syncThemeBtn(prefs.mode);
themeBtn?.addEventListener('click', () => syncThemeBtn(toggleColorMode()));

const fbBadge = qs('#gw-firebase-badge');
if (fbBadge) {
  const ok = isFirebaseConfigured();
  fbBadge.className = `badge ${ok ? 'badge--ready' : 'badge--warning'}`;
  fbBadge.textContent = ok ? 'เชื่อมต่อ Firebase แล้ว' : 'ยังไม่ตั้งค่า Firebase';
}

subscribeAuth(({ user, profile }) => {
  const btn = qs('#gw-auth-btn');
  if (!btn || !user) return;
  btn.textContent = profile?.displayName || user.email || 'เข้าหน้าแอดมิน';
  btn.href = './admin/dashboard.html';
});
