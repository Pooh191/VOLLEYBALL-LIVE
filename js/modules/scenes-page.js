import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { STANDARD_SCENES } from '../core/config.js';
import { GLOBAL_SESSION_ID, updateBroadcastState } from '../services/broadcast-service.js';
import { obsBridge } from '../services/obs-bridge-client.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'control', activeId: 'control-scenes', pageTitle: 'จัดการฉาก (Scene) และ Source' });

let currentObs = null;
let selectedScene = '';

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
      host.innerHTML = `<div class="text-sm text-muted">ยังไม่มี Source / Overlay ในฉากนี้</div>`;
      return;
    }
    host.innerHTML = items
      .map(
        (it) => `
      <div class="flex items-center justify-between gap-2" style="padding:10px 12px; border:1px solid var(--border-subtle); border-radius:10px;">
        <div>
          <strong>${escapeHTML(it.sourceName)}</strong>
          <div class="text-xs text-muted">${escapeHTML(it.inputKind || it.sourceType || '')}</div>
        </div>
        <button type="button" class="btn ${it.sceneItemEnabled ? 'btn-success' : 'btn-secondary'} btn-sm"
          data-item-id="${it.sceneItemId}" data-item-enabled="${it.sceneItemEnabled ? '1' : '0'}">
          ${it.sceneItemEnabled ? 'แสดงอยู่' : 'ซ่อนอยู่'}
        </button>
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
    input.value = '';
    renderScenes();
    showToast({ title: 'สร้างฉากใหม่ใน OBS แล้ว', message: name, type: 'success' });
  } catch (err) {
    showToast({ title: 'สร้างฉากไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-seed-12-scenes')?.addEventListener('click', async () => {
  try {
    const res = await obsBridge.seedScenes(STANDARD_SCENES.map((s) => s.name));
    currentObs = res.obs;
    renderScenes();
    showToast({ title: `สร้างเพิ่ม ${res.created?.length || 0} ฉากแล้ว`, type: 'success' });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-refresh-scenes')?.addEventListener('click', loadState);
loadState();
