import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { renderStatusPill } from '../components/status-pill.js';
import { showToast } from '../components/toast.js';
import { createRecord, deleteRecord, subscribeCollection, updateRecord } from '../services/db-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'admin', activeId: 'admin-matches', pageTitle: 'Match Management' });

const form = qs('#match-form');
const tbody = qs('#matches-tbody');
const emptyEl = qs('#matches-empty');
const tableWrap = qs('#matches-table-wrap');
let tournamentsMap = {};
let teamsMap = {};
let editingId = null;
let cache = [];

subscribeCollection('tournaments', (items) => {
  tournamentsMap = {};
  items.forEach((t) => { tournamentsMap[t.id] = t; });
  const sel = qs('#m-tournament');
  if (sel) {
    const prev = sel.value;
    sel.innerHTML = `<option value="">-- เลือกรายการ --</option>` +
      items.map((t) => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.name)}</option>`).join('');
    sel.value = prev;
  }
});

subscribeCollection('teams', (items) => {
  teamsMap = {};
  items.forEach((t) => { teamsMap[t.id] = t; });
  ['#m-team-a', '#m-team-b'].forEach((id) => {
    const sel = qs(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = `<option value="">-- เลือกทีม --</option>` +
      items.map((t) => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.name)}</option>`).join('');
    sel.value = prev;
  });
});

function resetForm() {
  editingId = null;
  form?.reset();
  qs('#m-best-of').value = '5';
  qs('#m-reg-pts').value = '25';
  qs('#m-final-pts').value = '15';
  qs('#m-submit').textContent = 'สร้างแมตช์การแข่งขัน';
  qs('#m-cancel').hidden = true;
}

qs('#m-cancel')?.addEventListener('click', resetForm);

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = qs('#m-submit');
  btn.disabled = true;
  try {
    const teamAId = qs('#m-team-a').value;
    const teamBId = qs('#m-team-b').value;
    if (!teamAId || !teamBId) throw new Error('กรุณาเลือกทั้งทีม A และทีม B');
    if (teamAId === teamBId) throw new Error('ทีม A และทีม B ต้องไม่เป็นทีมเดียวกัน');

    const tA = teamsMap[teamAId] || {};
    const tB = teamsMap[teamBId] || {};
    const tId = qs('#m-tournament').value;

    const payload = {
      tournamentId: tId,
      tournamentName: tournamentsMap[tId]?.name || '',
      teamAId,
      teamAName: tA.name || '',
      teamAShort: tA.shortName || tA.name || 'TEAM A',
      teamAColor: tA.color || '#2563eb',
      teamALogo: tA.logoUrl || '',
      teamBId,
      teamBName: tB.name || '',
      teamBShort: tB.shortName || tB.name || 'TEAM B',
      teamBColor: tB.color || '#e11d48',
      teamBLogo: tB.logoUrl || '',
      matchDate: qs('#m-date').value,
      matchTime: qs('#m-time').value,
      venue: qs('#m-venue').value.trim(),
      court: qs('#m-court').value.trim(),
      referees: qs('#m-referees').value.trim(),
      liveStreamUrl: qs('#m-stream-url').value.trim(),
      bestOf: Number(qs('#m-best-of').value) || 5,
      regularSetPoints: Number(qs('#m-reg-pts').value) || 25,
      finalSetPoints: Number(qs('#m-final-pts').value) || 15,
      winBy: 2,
      matchStatus: qs('#m-status').value,
    };

    if (editingId) {
      await updateRecord('matches', editingId, payload);
      showToast({ title: 'อัปเดตแมตช์แล้ว', type: 'success' });
    } else {
      await createRecord('matches', {
        ...payload,
        currentSet: 1,
        scoreA: 0,
        scoreB: 0,
        setsWonA: 0,
        setsWonB: 0,
        setResults: [],
        scoreRevision: 0,
        sidesSwapped: false,
      });
      showToast({ title: 'สร้างแมตช์ใหม่แล้ว', type: 'success' });
    }
    resetForm();
  } catch (err) {
    showToast({ title: 'บันทึกไม่สำเร็จ', message: err.message, type: 'danger', duration: 5000 });
  } finally {
    btn.disabled = false;
  }
});

subscribeCollection('matches', (items) => {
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
      (m) => `
      <tr>
        <td class="mono text-xs">${escapeHTML(m.matchDate || '-')} ${escapeHTML(m.matchTime || '')}</td>
        <td><strong>${escapeHTML(m.teamAName)}</strong> vs <strong>${escapeHTML(m.teamBName)}</strong></td>
        <td class="tabular">${escapeHTML(m.scoreA ?? 0)} - ${escapeHTML(m.scoreB ?? 0)} (${escapeHTML(m.setsWonA ?? 0)}:${escapeHTML(m.setsWonB ?? 0)})</td>
        <td>${renderStatusPill('match', m.matchStatus || 'scheduled')}</td>
        <td>
          <div class="flex gap-2">
            <a class="btn btn-primary btn-sm" href="../control/score.html?matchId=${encodeURIComponent(m.id)}">Score</a>
            <a class="btn btn-secondary btn-sm" href="../control/quick-broadcast.html?matchId=${encodeURIComponent(m.id)}">Live</a>
            <button type="button" class="btn btn-secondary btn-sm" data-edit="${escapeHTML(m.id)}">แก้ไข</button>
            <button type="button" class="btn btn-outline-danger btn-sm" data-del="${escapeHTML(m.id)}">ลบ</button>
          </div>
        </td>
      </tr>
    `
    )
    .join('');

  qsa('[data-edit]', tbody).forEach((b) =>
    b.addEventListener('click', () => {
      const m = cache.find((x) => x.id === b.dataset.edit);
      if (!m) return;
      editingId = m.id;
      qs('#m-tournament').value = m.tournamentId || '';
      qs('#m-team-a').value = m.teamAId || '';
      qs('#m-team-b').value = m.teamBId || '';
      qs('#m-date').value = m.matchDate || '';
      qs('#m-time').value = m.matchTime || '';
      qs('#m-venue').value = m.venue || '';
      qs('#m-court').value = m.court || '';
      qs('#m-referees').value = m.referees || '';
      qs('#m-stream-url').value = m.liveStreamUrl || '';
      qs('#m-best-of').value = String(m.bestOf || 5);
      qs('#m-reg-pts').value = String(m.regularSetPoints || 25);
      qs('#m-final-pts').value = String(m.finalSetPoints || 15);
      qs('#m-status').value = m.matchStatus || 'scheduled';
      qs('#m-submit').textContent = 'บันทึกการแก้ไข';
      qs('#m-cancel').hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    })
  );

  qsa('[data-del]', tbody).forEach((b) =>
    b.addEventListener('click', async () => {
      const ok = await showConfirmDialog({ title: 'ลบแมตช์นี้?', message: 'ยืนยันการลบข้อมูลแมตช์', confirmText: 'ลบแมตช์', tone: 'danger' });
      if (!ok) return;
      try {
        await deleteRecord('matches', b.dataset.del);
        showToast({ title: 'ลบแมตช์แล้ว', type: 'success' });
      } catch (err) {
        showToast({ title: 'ลบไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    })
  );
});
