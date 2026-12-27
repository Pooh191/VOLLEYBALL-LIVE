import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { createRecord, deleteRecord, subscribeCollection, updateRecord } from '../services/db-service.js';
import { uploadImage } from '../services/storage-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'admin', activeId: 'admin-teams', pageTitle: 'Team Management' });

const form = qs('#team-form');
const tbody = qs('#teams-tbody');
const emptyEl = qs('#teams-empty');
const tableWrap = qs('#teams-table-wrap');
let editingId = null;
let cache = [];

function resetForm() {
  editingId = null;
  form?.reset();
  qs('#tm-submit').textContent = 'บันทึกข้อมูลทีม';
  qs('#tm-cancel').hidden = true;
}

qs('#tm-cancel')?.addEventListener('click', resetForm);

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = qs('#tm-submit');
  btn.disabled = true;
  try {
    let logoUrl = qs('#tm-logo-url').value.trim();
    const file = qs('#tm-logo-file').files?.[0];
    if (file) logoUrl = await uploadImage('teams', file);

    const payload = {
      name: qs('#tm-name').value.trim(),
      shortName: (qs('#tm-short').value.trim() || qs('#tm-name').value.trim().slice(0, 6)).toUpperCase(),
      school: qs('#tm-school').value.trim(),
      color: qs('#tm-color').value,
      coach: qs('#tm-coach').value.trim(),
      manager: qs('#tm-manager').value.trim(),
      contact: qs('#tm-contact').value.trim(),
      logoUrl,
    };
    if (!payload.name) throw new Error('กรุณากรอกชื่อทีม');

    if (editingId) {
      await updateRecord('teams', editingId, payload);
      showToast({ title: 'อัปเดตข้อมูลทีมแล้ว', type: 'success' });
    } else {
      await createRecord('teams', payload);
      showToast({ title: 'เพิ่มทีมใหม่แล้ว', type: 'success' });
    }
    resetForm();
  } catch (err) {
    showToast({ title: 'บันทึกไม่สำเร็จ', message: err.message, type: 'danger' });
  } finally {
    btn.disabled = false;
  }
});

subscribeCollection('teams', (items) => {
  cache = items;
  if (!items.length) {
    emptyEl.hidden = false;
    tableWrap.hidden = true;
    return;
  }
  emptyEl.hidden = true;
  tableWrap.hidden = false;
  tbody.innerHTML = items
    .map(
      (t) => `
      <tr>
        <td>
          <div class="flex items-center gap-2">
            <span style="width:10px;height:24px;border-radius:3px;background:${escapeHTML(t.color || '#2563eb')};display:inline-block;"></span>
            ${t.logoUrl ? `<img src="${escapeHTML(t.logoUrl)}" alt="" width="28" height="28" style="border-radius:6px;object-fit:cover;" />` : ''}
            <strong>${escapeHTML(t.name)}</strong>
          </div>
        </td>
        <td class="mono">${escapeHTML(t.shortName || '-')}</td>
        <td>${escapeHTML(t.school || '-')}</td>
        <td>${escapeHTML(t.coach || '-')}</td>
        <td>
          <div class="flex gap-2">
            <button type="button" class="btn btn-secondary btn-sm" data-edit="${escapeHTML(t.id)}">แก้ไข</button>
            <button type="button" class="btn btn-outline-danger btn-sm" data-del="${escapeHTML(t.id)}">ลบ</button>
          </div>
        </td>
      </tr>
    `
    )
    .join('');

  qsa('[data-edit]', tbody).forEach((b) =>
    b.addEventListener('click', () => {
      const t = cache.find((x) => x.id === b.dataset.edit);
      if (!t) return;
      editingId = t.id;
      qs('#tm-name').value = t.name || '';
      qs('#tm-short').value = t.shortName || '';
      qs('#tm-school').value = t.school || '';
      qs('#tm-color').value = t.color || '#2563eb';
      qs('#tm-coach').value = t.coach || '';
      qs('#tm-manager').value = t.manager || '';
      qs('#tm-contact').value = t.contact || '';
      qs('#tm-logo-url').value = t.logoUrl || '';
      qs('#tm-submit').textContent = 'บันทึกการแก้ไข';
      qs('#tm-cancel').hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    })
  );

  qsa('[data-del]', tbody).forEach((b) =>
    b.addEventListener('click', async () => {
      const ok = await showConfirmDialog({ title: 'ลบทีมนี้?', message: 'ยืนยันการลบข้อมูลทีม', confirmText: 'ลบทีม', tone: 'danger' });
      if (!ok) return;
      try {
        await deleteRecord('teams', b.dataset.del);
        showToast({ title: 'ลบทีมแล้ว', type: 'success' });
      } catch (err) {
        showToast({ title: 'ลบไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    })
  );
});
