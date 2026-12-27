import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { createRecord, deleteRecord, subscribeCollection, updateRecord } from '../services/db-service.js';
import { uploadImage } from '../services/storage-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'admin', activeId: 'admin-tournaments', pageTitle: 'Tournament Management' });

const form = qs('#tournament-form');
const tbody = qs('#tournaments-tbody');
const emptyEl = qs('#tournaments-empty');
const tableWrap = qs('#tournaments-table-wrap');
let editingId = null;

function resetForm() {
  editingId = null;
  form?.reset();
  qs('#t-submit').textContent = 'บันทึกรายการแข่งขัน';
  qs('#t-cancel').hidden = true;
}

qs('#t-cancel')?.addEventListener('click', resetForm);

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = qs('#t-submit');
  btn.disabled = true;
  try {
    let logoUrl = qs('#t-logo-url').value.trim();
    const file = qs('#t-logo-file').files?.[0];
    if (file) logoUrl = await uploadImage('tournaments', file);

    const payload = {
      name: qs('#t-name').value.trim(),
      category: qs('#t-category').value,
      venue: qs('#t-venue').value.trim(),
      startDate: qs('#t-start').value,
      endDate: qs('#t-end').value,
      tournamentStatus: qs('#t-status').value,
      primaryColor: qs('#t-color').value,
      logoUrl,
      description: qs('#t-desc').value.trim(),
    };
    if (!payload.name) throw new Error('กรุณากรอกชื่อรายการแข่งขัน');

    if (editingId) {
      await updateRecord('tournaments', editingId, payload);
      showToast({ title: 'อัปเดตรายการแข่งขันแล้ว', type: 'success' });
    } else {
      await createRecord('tournaments', payload);
      showToast({ title: 'สร้างรายการแข่งขันแล้ว', type: 'success' });
    }
    resetForm();
  } catch (err) {
    showToast({ title: 'บันทึกไม่สำเร็จ', message: err.message, type: 'danger', duration: 5000 });
  } finally {
    btn.disabled = false;
  }
});

const TOURNAMENT_STATUS_TH = {
  draft: 'ฉบับร่าง',
  upcoming: 'กำลังจะมาถึง',
  registration: 'เปิดรับสมัคร',
  ongoing: 'กำลังแข่งขัน',
  completed: 'จบการแข่งขันแล้ว',
  cancelled: 'ยกเลิก',
};
let cache = [];
subscribeCollection('tournaments', (items) => {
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
            ${t.logoUrl ? `<img src="${escapeHTML(t.logoUrl)}" alt="" width="28" height="28" style="border-radius:6px;object-fit:cover;" />` : ''}
            <strong>${escapeHTML(t.name)}</strong>
          </div>
        </td>
        <td>${escapeHTML(t.category || '-')}</td>
        <td>${escapeHTML(t.venue || '-')}</td>
        <td class="mono text-xs">${escapeHTML(t.startDate || '-')}</td>
        <td><span class="badge badge--info">${escapeHTML(TOURNAMENT_STATUS_TH[t.tournamentStatus] || t.tournamentStatus || 'ฉบับร่าง')}</span></td>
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
      qs('#t-name').value = t.name || '';
      qs('#t-category').value = t.category || 'ชาย';
      qs('#t-venue').value = t.venue || '';
      qs('#t-start').value = t.startDate || '';
      qs('#t-end').value = t.endDate || '';
      qs('#t-status').value = t.tournamentStatus || 'draft';
      qs('#t-color').value = t.primaryColor || '#0ea5e9';
      qs('#t-logo-url').value = t.logoUrl || '';
      qs('#t-desc').value = t.description || '';
      qs('#t-submit').textContent = 'บันทึกการแก้ไข';
      qs('#t-cancel').hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    })
  );

  qsa('[data-del]', tbody).forEach((b) =>
    b.addEventListener('click', async () => {
      const ok = await showConfirmDialog({
        title: 'ลบรายการแข่งขัน?',
        message: 'การลบไม่สามารถย้อนกลับได้',
        confirmText: 'ลบรายการ',
        tone: 'danger',
      });
      if (!ok) return;
      try {
        await deleteRecord('tournaments', b.dataset.del);
        showToast({ title: 'ลบรายการแข่งขันแล้ว', type: 'success' });
      } catch (err) {
        showToast({ title: 'ลบไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    })
  );
});
