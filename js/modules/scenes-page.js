import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { buildSetupLayouts, getPublicBaseUrl, OVERLAY_PRESETS } from '../core/config.js';
import { GLOBAL_SESSION_ID, updateBroadcastState } from '../services/broadcast-service.js';
import { subscribeDocument } from '../services/db-service.js';
import { obsBridge } from '../services/obs-bridge-client.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'control', activeId: 'control-scenes', pageTitle: 'จัดการฉากและ Sources ใน OBS' });

let currentObs = null;
let selectedScene = '';
let publicBaseUrl = getPublicBaseUrl();

subscribeDocument('systemSettings', 'branding', (doc) => {
  if (doc?.publicBaseUrl) publicBaseUrl = doc.publicBaseUrl;
});

// Populate Overlay Preset dropdown
const presetSel = qs('#src-preset');
const srcNameInput = qs('#src-name');
const srcKindSel = qs('#src-kind');
const srcSceneSel = qs('#src-scene');

if (presetSel) {
  presetSel.innerHTML = OVERLAY_PRESETS.map(
    (p) => `<option value="${escapeHTML(p.key)}">${escapeHTML(p.title)}</option>`
  ).join('');
  srcNameInput.value = OVERLAY_PRESETS[0].sourceName;
}

presetSel?.addEventListener('change', () => {
  const p = OVERLAY_PRESETS.find((x) => x.key === presetSel.value);
  if (p && srcNameInput) srcNameInput.value = p.sourceName;
});

function syncSourceFields() {
  const kind = srcKindSel?.value || 'preset';
  qs('#src-preset-wrap').hidden = kind !== 'preset';
  qs('#src-url-wrap').hidden = kind !== 'browser_source';
  qs('#src-text-wrap').hidden = kind !== 'text';
  qs('#src-color-wrap').hidden = kind !== 'color_source_v3';
  if (kind === 'preset') {
    const p = OVERLAY_PRESETS.find((x) => x.key === presetSel?.value);
    if (p) srcNameInput.value = p.sourceName;
  } else if (kind === 'text' && srcNameInput.value.startsWith('VL - ')) {
    srcNameInput.value = 'ข้อความหน้าจอ';
  } else if (kind === 'color_source_v3' && srcNameInput.value.startsWith('VL - ')) {
    srcNameInput.value = 'พื้นหลังสี';
  }
}
srcKindSel?.addEventListener('change', syncSourceFields);
syncSourceFields();

function hexToAbgrInt(hex) {
  const clean = String(hex || '#0f172a').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0xff2a170f;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

function syncSceneDropdown() {
  if (!srcSceneSel || !currentObs?.scenes) return;
  const prev = srcSceneSel.value || selectedScene;
  srcSceneSel.innerHTML = currentObs.scenes
    .map((n) => `<option value="${escapeHTML(n)}">${escapeHTML(n)}</option>`)
    .join('');
  if (prev && currentObs.scenes.includes(prev)) srcSceneSel.value = prev;
}

async function loadState() {
  const notice = qs('#scenes-conn-notice');
  const host = qs('#scenes-list');
  try {
    const res = await obsBridge.status(true);
    currentObs = res.obs;
    if (!currentObs.connected) throw new Error('ยังไม่ได้เชื่อมต่อกับ OBS Studio');
    if (notice) notice.hidden = true;
    if (!selectedScene || !currentObs.scenes.includes(selectedScene)) {
      selectedScene = currentObs.currentScene || currentObs.scenes[0] || '';
    }
    syncSceneDropdown();
    renderScenes();
    if (selectedScene) loadSceneItems(selectedScene);
  } catch (err) {
    if (notice) {
      notice.hidden = false;
      notice.querySelector('span').textContent = `${err.message} — ไปเชื่อมต่อที่เมนู "สถานะ OBS" ก่อนใช้งาน`;
    }
    if (host) {
      host.innerHTML = `<div class="empty-state"><div class="empty-state__title">ยังไม่ได้เชื่อมต่อ OBS Studio</div><a href="./obs.html" class="btn btn-primary btn-sm">ไปหน้าเชื่อมต่อ OBS</a></div>`;
    }
  }
}

function renderScenes() {
  const host = qs('#scenes-list');
  if (!host || !currentObs?.scenes) return;
  syncSceneDropdown();
  host.innerHTML = currentObs.scenes
    .map(
      (name) => `
    <div class="card" style="border-color:${name === currentObs.currentScene ? 'var(--status-live)' : 'var(--border-subtle)'};">
      <div class="card__body flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2">
          ${name === currentObs.currentScene ? '<span class="badge badge--live"><span class="status-dot status-dot--pulse"></span>ออกอากาศอยู่</span>' : ''}
          <strong>${escapeHTML(name)}</strong>
        </div>
        <div class="flex gap-2 flex-wrap">
          <button type="button" class="btn btn-primary btn-sm" data-switch="${escapeHTML(name)}">สลับออกอากาศ</button>
          <button type="button" class="btn btn-secondary btn-sm" data-inspect="${escapeHTML(name)}">ดู Sources</button>
          <button type="button" class="btn btn-secondary btn-sm" data-rename="${escapeHTML(name)}">เปลี่ยนชื่อ</button>
          <button type="button" class="btn btn-outline-danger btn-sm" data-remove="${escapeHTML(name)}">ลบ</button>
        </div>
      </div>
    </div>`
    )
    .join('');

  qsa('[data-switch]', host).forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        const res = await obsBridge.switchScene(b.dataset.switch);
        currentObs = res.obs;
        selectedScene = b.dataset.switch;
        updateBroadcastState(GLOBAL_SESSION_ID, { activeScene: selectedScene }).catch(() => {});
        renderScenes();
        loadSceneItems(selectedScene);
        showToast({ title: 'สลับฉากออกอากาศแล้ว', message: selectedScene, type: 'success' });
      } catch (err) {
        showToast({ title: 'สลับฉากไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    })
  );

  qsa('[data-inspect]', host).forEach((b) =>
    b.addEventListener('click', () => {
      selectedScene = b.dataset.inspect;
      if (srcSceneSel) srcSceneSel.value = selectedScene;
      loadSceneItems(selectedScene);
    })
  );

  qsa('[data-rename]', host).forEach((b) =>
    b.addEventListener('click', async () => {
      const oldName = b.dataset.rename;
      const newName = window.prompt(`เปลี่ยนชื่อฉาก "${oldName}" เป็น:`, oldName);
      if (!newName || newName.trim() === oldName) return;
      try {
        const res = await obsBridge.renameScene(oldName, newName.trim());
        currentObs = res.obs;
        if (selectedScene === oldName) selectedScene = newName.trim();
        renderScenes();
        showToast({ title: 'เปลี่ยนชื่อฉากแล้ว', type: 'success' });
      } catch (err) {
        showToast({ title: 'เปลี่ยนชื่อไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    })
  );

  qsa('[data-remove]', host).forEach((b) =>
    b.addEventListener('click', async () => {
      const name = b.dataset.remove;
      const ok = await showConfirmDialog({
        title: `ลบฉาก "${name}" ออกจาก OBS?`,
        message: 'คำสั่งนี้จะลบฉากจริงในโปรแกรม OBS Studio ของคุณ',
        confirmText: 'ยืนยันลบฉาก',
        tone: 'danger',
      });
      if (!ok) return;
      try {
        const res = await obsBridge.removeScene(name);
        currentObs = res.obs;
        renderScenes();
        showToast({ title: 'ลบฉากแล้ว', type: 'info' });
      } catch (err) {
        showToast({ title: 'ลบไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    })
  );
}

async function loadSceneItems(sceneName) {
  const titleEl = qs('#items-scene-name');
  const host = qs('#scene-items-list');
  if (titleEl) titleEl.textContent = sceneName;
  if (!host) return;
  try {
    const res = await obsBridge.getSceneItems(sceneName);
    const items = res.items || [];
    if (!items.length) {
      host.innerHTML = `<div class="text-sm text-muted">ยังไม่มี Source / Overlay ในฉากนี้ — ใช้ฟอร์มด้านบนเพื่อเพิ่มได้เลย</div>`;
      return;
    }
    host.innerHTML = items
      .map(
        (it) => `
      <div class="flex items-center justify-between gap-2 flex-wrap" style="padding:10px 12px; border:1px solid var(--border-subtle); border-radius:10px;">
        <div>
          <strong>${escapeHTML(it.sourceName)}</strong>
          <div class="text-xs text-muted">${escapeHTML(it.inputKind || it.sourceType || '')}</div>
        </div>
        <div class="flex gap-2">
          <button type="button" class="btn ${it.sceneItemEnabled ? 'btn-success' : 'btn-secondary'} btn-sm"
            data-item-id="${it.sceneItemId}" data-item-enabled="${it.sceneItemEnabled ? '1' : '0'}">
            ${it.sceneItemEnabled ? 'แสดงอยู่' : 'ซ่อนอยู่'}
          </button>
          <button type="button" class="btn btn-outline-danger btn-sm" data-item-remove="${it.sceneItemId}" data-item-name="${escapeHTML(it.sourceName)}">นำออก</button>
        </div>
      </div>`
      )
      .join('');

    qsa('[data-item-id]', host).forEach((b) =>
      b.addEventListener('click', async () => {
        const next = b.dataset.itemEnabled !== '1';
        try {
          await obsBridge.toggleSceneItem(sceneName, Number(b.dataset.itemId), next);
          loadSceneItems(sceneName);
        } catch (err) {
          showToast({ title: 'สลับการแสดงผลไม่สำเร็จ', message: err.message, type: 'danger' });
        }
      })
    );

    qsa('[data-item-remove]', host).forEach((b) =>
      b.addEventListener('click', async () => {
        const ok = await showConfirmDialog({
          title: `นำ "${b.dataset.itemName}" ออกจากฉาก?`,
          message: `จะนำ Source นี้ออกจากฉาก "${sceneName}"`,
          confirmText: 'นำออก',
          tone: 'danger',
        });
        if (!ok) return;
        try {
          await obsBridge.removeSceneItem(sceneName, Number(b.dataset.itemRemove));
          loadSceneItems(sceneName);
          showToast({ title: 'นำ Source ออกจากฉากแล้ว', type: 'info' });
        } catch (err) {
          showToast({ title: 'นำออกไม่สำเร็จ', message: err.message, type: 'danger' });
        }
      })
    );
  } catch (err) {
    host.innerHTML = `<div class="text-sm text-muted">${escapeHTML(err.message)}</div>`;
  }
}

qs('#create-scene-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = qs('#new-scene-name');
  const name = input?.value.trim();
  if (!name) return;
  try {
    const res = await obsBridge.createScene(name);
    currentObs = res.obs;
    selectedScene = name;
    input.value = '';
    renderScenes();
    loadSceneItems(name);
    showToast({ title: 'สร้างฉากใหม่ใน OBS แล้ว', message: name, type: 'success' });
  } catch (err) {
    showToast({ title: 'สร้างฉากไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#create-source-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const sceneName = srcSceneSel?.value || selectedScene;
  const mode = srcKindSel?.value || 'preset';
  const inputName = srcNameInput?.value.trim();
  if (!sceneName) return showToast({ title: 'กรุณาเลือกฉากก่อน', type: 'warning' });
  if (!inputName) return showToast({ title: 'กรุณาตั้งชื่อ Source', type: 'warning' });

  const payload = { sceneName, inputName };
  if (mode === 'preset') {
    const preset = OVERLAY_PRESETS.find((p) => p.key === presetSel?.value);
    if (!preset) return;
    payload.inputKind = 'browser_source';
    payload.url = `${publicBaseUrl.replace(/\/+$/, '')}/${preset.file}`;
    payload.width = 1920;
    payload.height = 1080;
  } else if (mode === 'browser_source') {
    const url = qs('#src-url')?.value.trim();
    if (!url) return showToast({ title: 'กรุณากรอก URL', type: 'warning' });
    payload.inputKind = 'browser_source';
    payload.url = url;
    payload.width = 1920;
    payload.height = 1080;
  } else if (mode === 'text') {
    payload.inputKind = 'text';
    payload.text = qs('#src-text')?.value || 'VOLLEYBALL LIVE';
  } else if (mode === 'color_source_v3') {
    payload.inputKind = 'color_source_v3';
    payload.color = hexToAbgrInt(qs('#src-color')?.value);
    payload.width = 1920;
    payload.height = 1080;
  }

  const btn = qs('#btn-create-source');
  btn.disabled = true;
  try {
    const res = await obsBridge.createSource(payload);
    currentObs = res.obs;
    selectedScene = sceneName;
    loadSceneItems(sceneName);
    showToast({
      title: res.outcome?.createdSource ? 'สร้าง Source ใน OBS แล้ว!' : 'อัปเดต Source ใน OBS แล้ว!',
      message: `${inputName} → ${sceneName}`,
      type: 'success',
    });
  } catch (err) {
    showToast({ title: 'สร้าง Source ไม่สำเร็จ', message: err.message, type: 'danger', duration: 5500 });
  } finally {
    btn.disabled = false;
  }
});

qs('#btn-setup-all-scenes')?.addEventListener('click', async () => {
  const ok = await showConfirmDialog({
    title: 'ตั้งค่าฉาก 12 ฉาก + Overlay ครบชุดอัตโนมัติ?',
    message: `จะสร้าง/อัปเดตฉากและ Browser Source ทั้งหมดโดยใช้โดเมน ${publicBaseUrl} (ไม่ลบฉากเดิม)`,
    confirmText: 'เริ่มตั้งค่าอัตโนมัติ',
    tone: 'primary',
  });
  if (!ok) return;
  try {
    const res = await obsBridge.setupAll(buildSetupLayouts(publicBaseUrl, ''));
    currentObs = res.obs;
    renderScenes();
    if (selectedScene) loadSceneItems(selectedScene);
    const s = res.summary || {};
    showToast({
      title: 'ตั้งค่าฉาก + Overlay ครบชุดแล้ว!',
      message: `ฉากใหม่ +${s.createdScenes?.length || 0} • Source ใหม่ +${s.createdSources?.length || 0}`,
      type: 'success',
      duration: 5000,
    });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-refresh-scenes')?.addEventListener('click', loadState);
loadState();
