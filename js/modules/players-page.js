import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { getPositionLabel } from '../core/config.js';
import { createRecord, deleteRecord, subscribeCollection, updateRecord } from '../services/db-service.js';
import { uploadImage } from '../services/storage-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'admin', activeId: 'admin-players', pageTitle: 'Player Management' });

const form = qs('#player-form');
const tbody = qs('#players-tbody');
const emptyEl = qs('#players-empty');
const tableWrap = qs('#players-table-wrap');
const teamSelect = qs('#p-team');
let teamsMap = {};
let cache = [];
let editingId = null;

function resetForm() {
  editingId = null;
  form?.reset();
  qs('#p-submit').textContent = 'บันทึกนักกีฬา';
  qs('#p-cancel').hidden = true;
}

qs('#p-cancel')?.addEventListener('click', resetForm);

subscribeCollection('teams', (teams) => {
  teamsMap = {};
  teams.forEach((t) => { teamsMap[t.id] = t; });
  if (teamSelect) {
    const prev = teamSelect.value;
    teamSelect.innerHTML = `<option value="">-- เลือกทีม --</option>` +
      teams.map((t) => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.name)}</option>`).join('');
    teamSelect.value = prev;
  }
  renderPlayers();
});

function renderPlayers() {
  if (!cache.length) {
    emptyEl.hidden = false;
    tableWrap.hidden = true;
    return;
  }
  emptyEl.hidden = true;
  tableWrap.hidden = false;
  tbody.innerHTML = cache
    .map(
      (p) => `
      <tr>
        <td class="mono"><strong>#${escapeHTML(p.jerseyNumber ?? '-')}</strong></td>
        <td>
          <div class="flex items-center gap-2">
            ${p.photoUrl ? `<img src="${escapeHTML(p.photoUrl)}" alt="" width="28" height="28" style="border-radius:50%;object-fit:cover;" />` : ''}
            <strong>${escapeHTML(p.fullName)}</strong> ${p.nickname ? `<span class="text-muted text-xs">(${escapeHTML(p.nickname)})</span>` : ''}
          </div>
        </td>
        <td>${escapeHTML(teamsMap[p.teamId]?.name || '-')}</td>
        <td>${escapeHTML(getPositionLabel(p.position))}</td>
        <td class="tabular">${p.height ? `${escapeHTML(p.height)} cm` : '-'}</td>
        <td>
          <div class="flex gap-2">
            <button type="button" class="btn btn-secondary btn-sm" data-edit="${escapeHTML(p.id)}">แก้ไข</button>
            <button type="button" class="btn btn-outline-danger btn-sm" data-del="${escapeHTML(p.id)}">ลบ</button>
          </div>
        </td>
      </tr>
    `
    )
    .join('');

  qsa('[data-edit]', tbody).forEach((b) =>
    b.addEventListener('click', () => {
      const p = cache.find((x) => x.id === b.dataset.edit);
      if (!p) return;
      editingId = p.id;
      qs('#p-name').value = p.fullName || '';
      qs('#p-nick').value = p.nickname || '';
      qs('#p-jersey').value = p.jerseyNumber ?? '';
      qs('#p-pos').value = p.position || 'Outside Hitter';
      qs('#p-team').value = p.teamId || '';
      qs('#p-height').value = p.height || '';
      qs('#p-photo-url').value = p.photoUrl || '';
      qs('#p-bio').value = p.biography || '';
      qs('#p-submit').textContent = 'บันทึกการแก้ไข';
      qs('#p-cancel').hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    })
  );

  qsa('[data-del]', tbody).forEach((b) =>
    b.addEventListener('click', async () => {
      const ok = await showConfirmDialog({ title: 'ลบข้อมูลนักกีฬา?', message: 'ยืนยันการลบนักกีฬานี้', confirmText: 'ลบ', tone: 'danger' });
      if (!ok) return;
      try {
        await deleteRecord('players', b.dataset.del);
        showToast({ title: 'ลบนักกีฬาแล้ว', type: 'success' });
      } catch (err) {
        showToast({ title: 'ลบไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    })
  );
}

subscribeCollection('players', (items) => {
  cache = items;
  renderPlayers();
});

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = qs('#p-submit');
  btn.disabled = true;
  try {
    let photoUrl = qs('#p-photo-url').value.trim();
    const file = qs('#p-photo-file').files?.[0];
    if (file) photoUrl = await uploadImage('players', file);

    const payload = {
      fullName: qs('#p-name').value.trim(),
      nickname: qs('#p-nick').value.trim(),
      jerseyNumber: Number(qs('#p-jersey').value),
      position: qs('#p-pos').value,
      teamId: qs('#p-team').value,
      height: qs('#p-height').value ? Number(qs('#p-height').value) : null,
      photoUrl,
      biography: qs('#p-bio').value.trim(),
    };
    if (!payload.fullName) throw new Error('กรุณากรอกชื่อนักกีฬา');
    if (!payload.teamId) throw new Error('กรุณาเลือกทีม');

    if (editingId) {
      await updateRecord('players', editingId, payload);
      showToast({ title: 'อัปเดตนักกีฬาแล้ว', type: 'success' });
    } else {
      await createRecord('players', payload);
      showToast({ title: 'เพิ่มนักกีฬาแล้ว', type: 'success' });
    }
    resetForm();
  } catch (err) {
    showToast({ title: 'บันทึกไม่สำเร็จ', message: err.message, type: 'danger' });
  } finally {
    btn.disabled = false;
  }
});
