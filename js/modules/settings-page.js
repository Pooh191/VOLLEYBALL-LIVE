import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { getPublicBaseUrl, savePublicBaseUrl } from '../core/config.js';
import { isFirebaseConfigured } from '../core/firebase-config.js';
import { loadPreferences, resetBrandSettings, updateBrandSettings } from '../core/theme.js';
import { getRecord, upsertRecord } from '../services/db-service.js';
import { qs, qsa } from '../utils/dom.js';

initAppShell({
  section: 'admin',
  activeId: 'admin-settings',
  pageTitle: 'Custom Branding & Theme Studio',
});

const fields = {
  primary: qs('#brand-primary'),
  secondary: qs('#brand-secondary'),
  accent: qs('#brand-accent'),
  teamA: qs('#brand-team-a'),
  teamB: qs('#brand-team-b'),
  fontFamily: qs('#brand-font'),
};

function syncInputs(prefs) {
  if (fields.primary) {
    fields.primary.value = prefs.primary;
    qs('#brand-primary-hex').value = prefs.primary;
  }
  if (fields.secondary) {
    fields.secondary.value = prefs.secondary;
    qs('#brand-secondary-hex').value = prefs.secondary;
  }
  if (fields.accent) {
    fields.accent.value = prefs.accent;
    qs('#brand-accent-hex').value = prefs.accent;
  }
  if (fields.teamA) {
    fields.teamA.value = prefs.teamA;
    qs('#brand-team-a-hex').value = prefs.teamA;
  }
  if (fields.teamB) {
    fields.teamB.value = prefs.teamB;
    qs('#brand-team-b-hex').value = prefs.teamB;
  }
  if (fields.fontFamily) {
    fields.fontFamily.value = prefs.fontFamily;
  }
  qsa('[data-graphic-preset]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.graphicPreset === prefs.graphicTheme);
  });
}

syncInputs(loadPreferences());

function bindColorPair(pickerId, hexId, key) {
  const picker = qs(`#${pickerId}`);
  const hex = qs(`#${hexId}`);
  picker?.addEventListener('input', () => {
    hex.value = picker.value;
    updateBrandSettings({ [key]: picker.value, graphicTheme: 'custom' });
    qsa('[data-graphic-preset]').forEach((b) => b.classList.remove('is-active'));
  });
  hex?.addEventListener('change', () => {
    if (/^#[0-9a-fA-F]{6}$/.test(hex.value.trim())) {
      picker.value = hex.value.trim();
      updateBrandSettings({ [key]: hex.value.trim(), graphicTheme: 'custom' });
    } else {
      hex.value = picker.value;
      showToast({ title: 'รหัสสีไม่ถูกต้อง', message: 'กรุณาระบุสีแบบ HEX เช่น #0ea5e9', type: 'warning' });
    }
  });
}

bindColorPair('brand-primary', 'brand-primary-hex', 'primary');
bindColorPair('brand-secondary', 'brand-secondary-hex', 'secondary');
bindColorPair('brand-accent', 'brand-accent-hex', 'accent');
bindColorPair('brand-team-a', 'brand-team-a-hex', 'teamA');
bindColorPair('brand-team-b', 'brand-team-b-hex', 'teamB');

fields.fontFamily?.addEventListener('change', () => {
  updateBrandSettings({ fontFamily: fields.fontFamily.value });
  showToast({ title: 'เปลี่ยนฟอนต์ระบบแล้ว', message: fields.fontFamily.value, type: 'success', duration: 2000 });
});

const PRESETS = {
  'broadcast-sky': { primary: '#0ea5e9', secondary: '#6366f1', accent: '#f59e0b' },
  'arena-crimson': { primary: '#ef4444', secondary: '#f97316', accent: '#facc15' },
  'emerald-court': { primary: '#10b981', secondary: '#06b6d4', accent: '#f59e0b' },
  'royal-gold': { primary: '#6366f1', secondary: '#8b5cf6', accent: '#eab308' },
};

qsa('[data-graphic-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.graphicPreset;
    const preset = PRESETS[id];
    if (!preset) return;
    const updated = updateBrandSettings({ ...preset, graphicTheme: id });
    syncInputs(updated);
    showToast({ title: 'เปลี่ยน Graphic Theme แล้ว', message: btn.textContent.trim(), type: 'success', duration: 2000 });
  });
});

const publicUrlInput = qs('#brand-public-url');
if (publicUrlInput) publicUrlInput.value = getPublicBaseUrl();

if (isFirebaseConfigured()) {
  getRecord('systemSettings', 'branding').then((doc) => {
    if (!doc) return;
    if (publicUrlInput && doc.publicBaseUrl) publicUrlInput.value = doc.publicBaseUrl;
    if (!Array.isArray(doc.sponsors)) return;
    [1, 2, 3, 4].forEach((n, idx) => {
      const el = qs(`#brand-sponsor-${n}`);
      if (el && doc.sponsors[idx]) el.value = doc.sponsors[idx];
    });
  }).catch(() => {});
}

qs('#btn-save-brand-notice')?.addEventListener('click', async () => {
  const prefs = loadPreferences();
  const sponsors = [1, 2, 3, 4].map((n) => qs(`#brand-sponsor-${n}`)?.value.trim() || '');
  let publicBaseUrl = getPublicBaseUrl();
  try {
    if (publicUrlInput?.value.trim()) {
      publicBaseUrl = savePublicBaseUrl(publicUrlInput.value.trim());
    }
  } catch (err) {
    showToast({ title: 'URL โดเมนไม่ถูกต้อง', message: err.message, type: 'warning' });
    return;
  }
  if (!isFirebaseConfigured()) {
    showToast({
      title: 'บันทึกไว้ในเบราว์เซอร์แล้ว',
      message: 'เชื่อมต่อ Firebase ใน js/core/firebase-config.js เพื่อซิงก์ข้ามทุกเครื่องและ Overlay',
      type: 'info',
    });
    return;
  }
  try {
    await upsertRecord('systemSettings', 'branding', {
      primary: prefs.primary,
      secondary: prefs.secondary,
      accent: prefs.accent,
      teamA: prefs.teamA,
      teamB: prefs.teamB,
      fontFamily: prefs.fontFamily,
      graphicTheme: prefs.graphicTheme,
      publicBaseUrl,
      sponsors,
    });
    showToast({ title: 'บันทึกการตั้งค่าและโดเมนหลักลง Firestore แล้ว', message: 'Overlay และหน้าผู้ชมจะอัปเดตทันที', type: 'success' });
  } catch (err) {
    showToast({ title: 'บันทึกไม่สำเร็จ', message: 'ต้องเข้าสู่ระบบสิทธิ์ผู้ดูแลระบบ (' + err.message + ')', type: 'danger' });
  }
});

qs('#btn-reset-brand')?.addEventListener('click', async () => {
  const ok = await showConfirmDialog({
    title: 'รีเซ็ตสีแบรนด์เป็นค่าเริ่มต้น?',
    message: 'ค่าสี Theme, สีทีม A/B และฟอนต์ในเบราว์เซอร์จะกลับเป็นค่ามาตรฐานของ VOLLEYBALL LIVE',
    confirmText: 'รีเซ็ตค่าเริ่มต้น',
    tone: 'warning',
  });
  if (!ok) return;
  syncInputs(resetBrandSettings());
  showToast({ title: 'รีเซ็ตธีมเรียบร้อยแล้ว', type: 'success' });
});
