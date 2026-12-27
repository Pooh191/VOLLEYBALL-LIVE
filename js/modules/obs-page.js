import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { renderStatusPill } from '../components/status-pill.js';
import { showToast } from '../components/toast.js';
import { buildSetupLayouts, getPublicBaseUrl, savePublicBaseUrl, STANDARD_SCENES } from '../core/config.js';
import { GLOBAL_SESSION_ID, updateBroadcastState } from '../services/broadcast-service.js';
import { subscribeCollection, subscribeDocument } from '../services/db-service.js';
import {
  captureAutoPairHash,
  getObsMode,
  loadBridgeConfig,
  obsBridge,
  saveBridgeConfig,
  setObsMode,
} from '../services/obs-bridge-client.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({
  section: 'control',
  activeId: 'control-obs',
  pageTitle: 'เชื่อมต่อ OBS Studio',
});

// Initialize hosted domain URL (never 192.168.x.x)
const baseUrlInput = qs('#obs-base-url');
if (baseUrlInput) baseUrlInput.value = getPublicBaseUrl();
subscribeDocument('systemSettings', 'branding', (doc) => {
  if (doc?.publicBaseUrl && baseUrlInput) {
    baseUrlInput.value = doc.publicBaseUrl;
  }
});

// Populate match selector for binding overlays
const obsMatchSelect = qs('#obs-match-select');
subscribeCollection('matches', (items) => {
  if (!obsMatchSelect) return;
  const prev = obsMatchSelect.value;
  obsMatchSelect.innerHTML =
    `<option value="">-- ใช้แมตช์ที่ Active จากหน้าควบคุม --</option>` +
    items.map((m) => `<option value="${escapeHTML(m.id)}">${escapeHTML(m.teamAName)} vs ${escapeHTML(m.teamBName)}</option>`).join('');
  obsMatchSelect.value = prev;
});

// Auto-pair automatically when opened via start-volleyball-live.bat (#bridgeToken=...)
const autoPaired = captureAutoPairHash();
const savedCfg = autoPaired || loadBridgeConfig();
qs('#bridge-url').value = savedCfg.url;
qs('#bridge-token').value = savedCfg.token;

if (autoPaired) {
  showToast({
    title: 'จับคู่กับ Bridge อัตโนมัติแล้ว!',
    message: 'กำลังตรวจสอบสถานะ OBS Studio ของคุณ...',
    type: 'success',
    duration: 3200,
  });
}

function syncModeUI() {
  const mode = getObsMode();
  const isBridge = mode === 'bridge';
  qsa('[data-obs-mode]').forEach((b) => {
    b.setAttribute('aria-selected', b.dataset.obsMode === mode ? 'true' : 'false');
  });
  const pairLink = qs('#btn-autopair-link');
  const hintText = qs('#obs-hint-text');
  const bridgeUrlField = qs('#bridge-url-field');
  const bridgeTokField = qs('#bridge-token-field');
  if (pairLink) pairLink.hidden = !isBridge;
  if (bridgeUrlField) bridgeUrlField.hidden = !isBridge;
  if (bridgeTokField) bridgeTokField.hidden = !isBridge;
  if (hintText) {
    hintText.innerHTML = isBridge
      ? '<strong>โหมด Bridge (สำรอง):</strong> เปิดไฟล์ <code>start-volleyball-live.bat</code> ทิ้งไว้บนคอมที่เปิด OBS แล้วกดปุ่ม "จับคู่อัตโนมัติ"'
      : '<strong>ไม่ต้องโหลดโปรแกรมเพิ่ม:</strong> 1) ใน OBS ไปที่ <em>Tools → WebSocket Server Settings</em> → ติ๊ก <em>Enable WebSocket Server</em> (พอร์ต 4455) → กด OK &nbsp; 2) กดปุ่ม <strong>"เชื่อมต่อ OBS"</strong> ด้านล่างได้เลย <em>(ถ้าเบราว์เซอร์ถามสิทธิ์เครือข่ายในเครื่อง ให้กด Allow / อนุญาต)</em>';
  }
  updatePairBadge();
}

qsa('[data-obs-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setObsMode(btn.dataset.obsMode);
    syncModeUI();
    checkBridge(false);
  });
});

function updatePairBadge() {
  const pairBadge = qs('#pair-status-badge');
  const badge = qs('#bridge-health-badge');
  const mode = getObsMode();
  if (mode === 'direct') {
    if (badge) {
      badge.className = 'badge badge--ready';
      badge.textContent = 'เชื่อมต่อตรง (ไม่ใช้ Bridge)';
    }
    if (pairBadge) {
      pairBadge.className = lastStatus?.connected ? 'badge badge--ready' : 'badge badge--info';
      pairBadge.textContent = lastStatus?.connected ? 'เชื่อมต่อ OBS แล้ว' : 'พร้อมเชื่อมต่อ';
    }
    return;
  }
  const cfg = loadBridgeConfig();
  if (!pairBadge) return;
  if (cfg.token) {
    pairBadge.className = 'badge badge--ready';
    pairBadge.textContent = 'จับคู่ Token แล้ว';
  } else {
    pairBadge.className = 'badge badge--warning';
    pairBadge.textContent = 'ยังไม่ได้จับคู่';
  }
}

let pollTimer = null;
let lastStatus = null;

function renderStatus(s) {
  lastStatus = s;
  const connEl = qs('#obs-val-conn');
  const verEl = qs('#obs-val-ver');
  const sceneEl = qs('#obs-val-scene');
  const updEl = qs('#obs-val-updated');
  const streamEl = qs('#obs-val-stream');
  const streamTime = qs('#obs-val-stream-time');
  const recEl = qs('#obs-val-record');
  const recTime = qs('#obs-val-record-time');
  const castPill = qs('#obs-broadcast-status');
  const errBox = qs('#obs-error-box');
  const errText = qs('#obs-error-text');
  const discBtn = qs('#btn-obs-disconnect');

  if (!s) return;
  if (connEl) connEl.textContent = s.connected ? 'เชื่อมต่อแล้ว' : s.connecting ? 'กำลังเชื่อมต่อ...' : 'ยังไม่เชื่อมต่อ';
  if (verEl) verEl.textContent = s.obsVersion ? `OBS v${s.obsVersion}` : 'รอเปิด WebSocket ใน OBS';
  if (sceneEl) sceneEl.textContent = s.currentScene || '—';
  if (updEl) updEl.textContent = `อัปเดตล่าสุด: ${new Date().toLocaleTimeString('th-TH')}`;
  if (streamEl) streamEl.textContent = s.streaming ? 'กำลังไลฟ์สด' : 'หยุดอยู่';
  if (streamTime) streamTime.textContent = s.streamTimecode || '00:00:00';
  if (recEl) recEl.textContent = s.recording ? 'กำลังบันทึก' : 'หยุดอยู่';
  if (recTime) recTime.textContent = s.recordTimecode || '00:00:00';
  if (discBtn) discBtn.hidden = !s.connected;
  if (castPill) castPill.innerHTML = renderStatusPill('broadcast', s.streaming ? 'live' : s.connected ? 'paused' : 'offline');

  if (errBox && errText) {
    errBox.hidden = !s.lastError;
    errText.textContent = s.lastError || '';
  }

  renderScenes(s.connected && s.scenes?.length ? s.scenes : null, s.currentScene);
}

function renderScenes(realScenes, activeScene) {
  const host = qs('#obs-scene-grid');
  const sub = qs('#obs-scenes-subtitle');
  if (!host) return;

  if (realScenes) {
    if (sub) sub.textContent = `ฉากจริงจาก OBS Studio (${realScenes.length} ฉาก) — กดเพื่อสลับภาพทันที`;
    host.innerHTML = realScenes
      .map(
        (name) => `
      <button type="button" class="scene-card ${name === activeScene ? 'is-active' : ''}" data-live-scene="${escapeHTML(name)}">
        <div class="scene-card__thumb">${name === activeScene ? 'ON AIR' : 'SCENE'}</div>
        <div class="scene-card__name">${escapeHTML(name)}</div>
        <span class="text-xs text-muted">${name === activeScene ? 'กำลังออกอากาศ' : 'กดเพื่อสลับฉาก'}</span>
      </button>`
      )
      .join('');

    qsa('[data-live-scene]', host).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await obsBridge.switchScene(btn.dataset.liveScene);
          renderStatus(res.obs);
          updateBroadcastState(GLOBAL_SESSION_ID, { activeScene: btn.dataset.liveScene }).catch(() => {});
          showToast({ title: 'สลับฉาก OBS แล้ว', message: btn.dataset.liveScene, type: 'success', duration: 2000 });
        } catch (err) {
          showToast({ title: 'สลับฉากไม่สำเร็จ', message: err.message, type: 'danger' });
        }
      });
    });
  } else {
    if (sub) sub.textContent = 'ยังไม่ได้เชื่อมต่อ OBS — ด้านล่างคือตัวอย่าง 12 ฉากมาตรฐาน (กด "สร้างฉากมาตรฐาน 12 ฉาก" หลังเชื่อมต่อได้)';
    host.innerHTML = STANDARD_SCENES.map(
      (s) => `
      <div class="scene-card" style="opacity:0.75; cursor:default;">
        <div class="scene-card__thumb">${escapeHTML(s.id.toUpperCase())}</div>
        <div class="scene-card__name">${escapeHTML(s.name)}</div>
        <span class="text-xs text-muted">${escapeHTML(s.note)}</span>
      </div>`
    ).join('');
  }
}

async function checkBridge(refreshObs = false) {
  const badge = qs('#bridge-health-badge');
  const hint = qs('#obs-autopair-hint');
  const mode = getObsMode();
  updatePairBadge();

  if (mode === 'direct') {
    if (hint) hint.hidden = Boolean(lastStatus?.connected);
    try {
      const res = await obsBridge.status(refreshObs);
      renderStatus(res.obs);
      updatePairBadge();
    } catch {
      // ignore idle errors before user clicks connect
    }
    return;
  }

  try {
    await obsBridge.health();
    if (badge) {
      badge.className = 'badge badge--ready';
      badge.textContent = 'เปิด Bridge แล้ว';
    }
    const cfg = loadBridgeConfig();
    if (hint) hint.hidden = Boolean(cfg.token && lastStatus?.connected);
    if (cfg.token) {
      const res = await obsBridge.status(refreshObs);
      renderStatus(res.obs);
    }
  } catch (err) {
    if (badge) {
      badge.className = 'badge badge--warning';
      badge.textContent = 'ยังไม่เปิด Bridge';
    }
    if (hint) hint.hidden = false;
    if (lastStatus) {
      renderStatus({ ...lastStatus, connected: false, lastError: err.message });
    }
  }
}

syncModeUI();
renderScenes(null, null);
checkBridge(false);
pollTimer = setInterval(() => {
  if (document.visibilityState === 'visible') checkBridge(true);
}, 3000);
window.addEventListener('beforeunload', () => clearInterval(pollTimer));

qs('#obs-connect-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const mode = getObsMode();
  if (mode === 'bridge') {
    const prev = loadBridgeConfig();
    const urlVal = qs('#bridge-url').value.trim() || prev.url;
    const tokenVal = qs('#bridge-token').value.trim() || prev.token;
    if (!tokenVal) {
      const details = qs('#obs-advanced-details');
      if (details) details.open = true;
      showToast({
        title: 'ยังไม่ได้จับคู่กับ Bridge',
        message: 'ดับเบิลคลิกไฟล์ start-volleyball-live.bat หรือเปลี่ยนไปแท็บ "เชื่อมต่อตรง (ไม่ต้องโหลด)"',
        type: 'warning',
        duration: 5000,
      });
      return;
    }
    saveBridgeConfig({ url: urlVal, token: tokenVal });
  }
  updatePairBadge();
  const btn = qs('#btn-obs-connect');
  btn.disabled = true;
  btn.textContent = 'กำลังเชื่อมต่อ...';
  try {
    const res = await obsBridge.connectObs({
      host: qs('#obs-host').value.trim() || '127.0.0.1',
      port: Number(qs('#obs-port').value) || 4455,
      password: qs('#obs-password').value,
      remember: qs('#obs-remember').checked,
    });
    renderStatus(res.obs);
    updatePairBadge();
    qs('#obs-password').value = '';
    showToast({ title: 'เชื่อมต่อ OBS Studio สำเร็จ!', message: `ฉากปัจจุบัน: ${res.obs.currentScene || '-'}`, type: 'success' });
  } catch (err) {
    showToast({ title: 'เชื่อมต่อไม่สำเร็จ', message: err.message, type: 'danger', duration: 6500 });
  } finally {
    btn.disabled = false;
    btn.textContent = 'เชื่อมต่อ OBS';
  }
});

qs('#btn-obs-disconnect')?.addEventListener('click', async () => {
  try {
    const res = await obsBridge.disconnectObs();
    renderStatus(res.obs);
    showToast({ title: 'ตัดการเชื่อมต่อ OBS แล้ว', type: 'info' });
  } catch (err) {
    showToast({ title: 'เกิดข้อผิดพลาด', message: err.message, type: 'danger' });
  }
});

qs('#btn-obs-refresh')?.addEventListener('click', () => checkBridge(true));

qs('#btn-start-stream')?.addEventListener('click', async () => {
  const ok = await showConfirmDialog({
    title: 'ยืนยันเริ่มถ่ายทอดสด (Start Stream)?',
    message: 'OBS จะเริ่มส่งสัญญาณไปยังปลายทางสตรีมที่คุณตั้งค่าไว้ทันที',
    confirmText: 'เริ่มถ่ายทอดสด',
    tone: 'primary',
  });
  if (!ok) return;
  try {
    const res = await obsBridge.startStream();
    renderStatus(res.obs);
    updateBroadcastState(GLOBAL_SESSION_ID, { broadcastStatus: 'live' }).catch(() => {});
    showToast({ title: 'เริ่มถ่ายทอดสดแล้ว!', type: 'success' });
  } catch (err) {
    showToast({ title: 'เริ่มถ่ายทอดสดไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-stop-stream')?.addEventListener('click', async () => {
  const ok = await showConfirmDialog({
    title: 'ยืนยันหยุดถ่ายทอดสด (Stop Stream)?',
    message: 'การหยุดสตรีมจะตัดสัญญาณของผู้ชมทุกคนทันที',
    confirmText: 'ยืนยันหยุดถ่ายทอดสด',
    tone: 'danger',
  });
  if (!ok) return;
  try {
    const res = await obsBridge.stopStream();
    renderStatus(res.obs);
    updateBroadcastState(GLOBAL_SESSION_ID, { broadcastStatus: 'ended' }).catch(() => {});
    showToast({ title: 'หยุดถ่ายทอดสดแล้ว', type: 'warning' });
  } catch (err) {
    showToast({ title: 'หยุดสตรีมไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-start-record')?.addEventListener('click', async () => {
  try {
    const res = await obsBridge.startRecord();
    renderStatus(res.obs);
    showToast({ title: 'เริ่มบันทึกวิดีโอแล้ว', type: 'success' });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-stop-record')?.addEventListener('click', async () => {
  try {
    const res = await obsBridge.stopRecord();
    renderStatus(res.obs);
    showToast({ title: 'หยุดบันทึกวิดีโอแล้ว', type: 'info' });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-refresh-browser')?.addEventListener('click', async () => {
  try {
    const res = await obsBridge.refreshBrowserSource();
    showToast({
      title: 'รีเฟรช Overlay ใน OBS แล้ว',
      message: res.refreshed?.length ? res.refreshed.join(', ') : 'ไม่พบ Browser Source ใน OBS',
      type: 'success',
    });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-setup-all')?.addEventListener('click', async () => {
  let baseUrl;
  try {
    baseUrl = savePublicBaseUrl(baseUrlInput?.value.trim() || getPublicBaseUrl());
  } catch (err) {
    return showToast({ title: 'URL โดเมนไม่ถูกต้อง', message: err.message, type: 'warning' });
  }
  const matchId = obsMatchSelect?.value || '';
  const ok = await showConfirmDialog({
    title: 'สร้างฉาก 12 ฉาก + Overlay ครบชุดใน OBS?',
    message: `ระบบจะสร้าง/อัปเดตฉากมาตรฐานทั้ง 12 ฉาก พร้อมผูก Browser Source (1920×1080) โดยใช้โดเมน ${baseUrl} ให้โดยอัตโนมัติ (ไม่ลบฉากเดิมของคุณ)`,
    confirmText: 'เริ่มสร้างอัตโนมัติ',
    tone: 'primary',
  });
  if (!ok) return;

  const btn = qs('#btn-setup-all');
  btn.disabled = true;
  btn.textContent = 'กำลังสร้างฉากและ Overlay...';
  try {
    const layouts = buildSetupLayouts(baseUrl, matchId);
    const res = await obsBridge.setupAll(layouts);
    renderStatus(res.obs);
    const s = res.summary || {};
    showToast({
      title: 'ตั้งค่า OBS ครบชุดเสร็จแล้ว!',
      message: `ฉากใหม่ +${s.createdScenes?.length || 0} • Source ใหม่ +${s.createdSources?.length || 0} • อัปเดต URL ${s.updatedSources?.length || 0}`,
      type: 'success',
      duration: 6000,
    });
  } catch (err) {
    showToast({ title: 'สร้างฉาก/Overlay ไม่สำเร็จ', message: err.message, type: 'danger', duration: 6000 });
  } finally {
    btn.disabled = false;
    btn.textContent = 'สร้างฉาก 12 ฉาก + Overlay ครบชุดใน OBS';
  }
});

qs('#btn-seed-scenes')?.addEventListener('click', async () => {
  const ok = await showConfirmDialog({
    title: 'สร้างฉากมาตรฐาน 12 ฉากใน OBS?',
    message: 'ระบบจะสร้างฉากที่ยังไม่มีใน OBS ให้ครบทั้ง 12 ฉาก (ไม่ลบฉากเดิมของคุณ)',
    confirmText: 'สร้างฉากทันที',
    tone: 'primary',
  });
  if (!ok) return;
  try {
    const res = await obsBridge.seedScenes(STANDARD_SCENES.map((s) => s.name));
    renderStatus(res.obs);
    showToast({
      title: `สร้างเพิ่ม ${res.created?.length || 0} ฉากแล้ว`,
      message: res.created?.length ? 'เปิดหน้า "จัดการฉาก" เพื่อเพิ่มกล้องและ Overlay ได้เลย' : 'มีฉากครบทั้งหมดอยู่แล้ว',
      type: 'success',
    });
  } catch (err) {
    showToast({ title: 'สร้างฉากไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});
