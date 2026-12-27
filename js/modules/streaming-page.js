import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { createRecord, deleteRecord, subscribeCollection, updateRecord } from '../services/db-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'control', activeId: 'control-streaming', pageTitle: 'ปลายทางถ่ายทอดสด' });

const DEFAULT_RTMP = {
  youtube: 'rtmp://a.rtmp.youtube.com/live2',
  facebook: 'rtmps://live-api-s.facebook.com:443/rtmp/',
  custom: '',
};

const PLATFORM_LABEL = {
  youtube: 'YouTube Live',
  facebook: 'Facebook Live',
  custom: 'Custom RTMP',
};

const form = qs('#stream-dest-form');
const platformSel = qs('#sd-platform');
const serverInput = qs('#sd-server');
const tbody = qs('#sd-tbody');
const emptyEl = qs('#sd-empty');
const wrapEl = qs('#sd-table-wrap');
let editingId = null;
let cache = [];

platformSel?.addEventListener('change', () => {
  if (!editingId) serverInput.value = DEFAULT_RTMP[platformSel.value] || '';
});

function resetForm() {
  editingId = null;
  form?.reset();
  serverInput.value = DEFAULT_RTMP.youtube;
  qs('#sd-submit').textContent = 'บันทึกปลายทาง';
  qs('#sd-cancel').hidden = true;
}

qs('#sd-cancel')?.addEventListener('click', resetForm);

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = qs('#sd-submit');
  btn.disabled = true;
  try {
    const payload = {
      name: qs('#sd-name').value.trim(),
      platform: platformSel.value,
      serverUrl: serverInput.value.trim(),
      publicWatchUrl: qs('#sd-watch-url').value.trim(),
      enabled: qs('#sd-enabled').checked,
      notes: qs('#sd-notes').value.trim(),
      // SECURITY: Never store Stream Key in Firestore!
    };
    if (!payload.name) throw new Error('กรุณากรอกชื่อปลายทาง');

    if (editingId) {
      await updateRecord('streamingDestinations', editingId, payload);
      showToast({ title: 'อัปเดตปลายทางถ่ายทอดสดแล้ว', type: 'success' });
    } else {
      await createRecord('streamingDestinations', payload);
      showToast({ title: 'เพิ่มปลายทางถ่ายทอดสดแล้ว', type: 'success' });
    }
    resetForm();
  } catch (err) {
    showToast({ title: 'บันทึกไม่สำเร็จ', message: err.message, type: 'danger' });
  } finally {
    btn.disabled = false;
  }
});

subscribeCollection(
  'streamingDestinations',
  (items) => {
    cache = items;
    if (!items.length) {
      emptyEl.hidden = false;
      wrapEl.hidden = true;
      return;
    }
    emptyEl.hidden = true;
    wrapEl.hidden = false;
    tbody.innerHTML = items
      .map(
        (d) => `
      <tr>
        <td><strong>${escapeHTML(d.name)}</strong><div class="text-xs text-muted">${escapeHTML(d.notes || '')}</div></td>
        <td><span class="badge badge--info">${escapeHTML(PLATFORM_LABEL[d.platform] || d.platform)}</span></td>
        <td class="mono text-xs">${escapeHTML(d.serverUrl || '-')}</td>
        <td><span class="badge ${d.enabled ? 'badge--ready' : 'badge--neutral'}">${d.enabled ? 'เปิดใช้' : 'ปิดไว้'}</span></td>
        <td>
          <div class="flex gap-2">
            ${d.publicWatchUrl ? `<a class="btn btn-secondary btn-sm" href="${escapeHTML(d.publicWatchUrl)}" target="_blank" rel="noopener">เปิดลิงก์ชม</a>` : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-edit="${escapeHTML(d.id)}">แก้ไข</button>
            <button type="button" class="btn btn-outline-danger btn-sm" data-del="${escapeHTML(d.id)}">ลบ</button>
          </div>
        </td>
      </tr>`
      )
      .join('');

    qsa('[data-edit]', tbody).forEach((b) =>
      b.addEventListener('click', () => {
        const d = cache.find((x) => x.id === b.dataset.edit);
        if (!d) return;
        editingId = d.id;
        qs('#sd-name').value = d.name || '';
        platformSel.value = d.platform || 'youtube';
        serverInput.value = d.serverUrl || '';
        qs('#sd-watch-url').value = d.publicWatchUrl || '';
        qs('#sd-enabled').checked = Boolean(d.enabled);
        qs('#sd-notes').value = d.notes || '';
        qs('#sd-submit').textContent = 'บันทึกการแก้ไข';
        qs('#sd-cancel').hidden = false;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      })
    );

    qsa('[data-del]', tbody).forEach((b) =>
      b.addEventListener('click', async () => {
        const ok = await showConfirmDialog({
          title: 'ลบปลายทางนี้?',
          message: 'ยืนยันการลบปลายทางถ่ายทอดสด',
          confirmText: 'ลบ',
          tone: 'danger',
        });
        if (!ok) return;
        try {
          await deleteRecord('streamingDestinations', b.dataset.del);
          showToast({ title: 'ลบปลายทางแล้ว', type: 'info' });
        } catch (err) {
          showToast({ title: 'ลบไม่สำเร็จ', message: err.message, type: 'danger' });
        }
      })
    );
  },
  {},
  (err) => {
    emptyEl.hidden = false;
    wrapEl.hidden = true;
    emptyEl.querySelector('.empty-state__title').textContent = 'ต้องเข้าสู่ระบบสิทธิ์ผู้กำกับถ่ายทอดสด / ผู้ดูแลระบบ';
    emptyEl.querySelector('.empty-state__desc').textContent = err.message;
  }
);
