import { initAppShell } from '../components/shell.js';
import { showToast } from '../components/toast.js';
import { createRecord, deleteRecord, subscribeCollection } from '../services/db-service.js';
import { downloadCSV } from '../utils/csv.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'admin', activeId: 'admin-statistics', pageTitle: 'Statistics Engine' });

let matches = [];
let players = [];
let stats = [];

subscribeCollection('matches', (items) => {
  matches = items;
  const sel = qs('#st-match');
  if (sel) {
    const prev = sel.value;
    sel.innerHTML = `<option value="">-- เลือกแมตช์ --</option>` +
      items.map((m) => `<option value="${escapeHTML(m.id)}">${escapeHTML(m.teamAName)} vs ${escapeHTML(m.teamBName)}</option>`).join('');
    sel.value = prev;
  }
});

subscribeCollection('players', (items) => {
  players = items;
  const sel = qs('#st-player');
  if (sel) {
    const prev = sel.value;
    sel.innerHTML = `<option value="">-- สถิติระดับทีม (ไม่ระบุคน) --</option>` +
      items.map((p) => `<option value="${escapeHTML(p.id)}">#${escapeHTML(p.jerseyNumber)} ${escapeHTML(p.fullName)}</option>`).join('');
    sel.value = prev;
  }
});

subscribeCollection('statistics', (items) => {
  stats = items;
  const tbody = qs('#stats-tbody');
  const empty = qs('#stats-empty');
  const wrap = qs('#stats-table-wrap');
  if (!items.length) {
    empty.hidden = false;
    wrap.hidden = true;
    return;
  }
  empty.hidden = true;
  wrap.hidden = false;
  tbody.innerHTML = items
    .map(
      (s) => `
      <tr>
        <td>${escapeHTML(s.matchLabel || s.matchId)}</td>
        <td>${escapeHTML(s.playerName || 'Team')}</td>
        <td><span class="badge badge--info">${escapeHTML(s.category)}</span></td>
        <td class="tabular">${escapeHTML(s.value)}</td>
        <td>${escapeHTML(s.note || '-')}</td>
        <td><button type="button" class="btn btn-outline-danger btn-sm" data-del="${escapeHTML(s.id)}">ลบ</button></td>
      </tr>
    `
    )
    .join('');
  qsa('[data-del]', tbody).forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await deleteRecord('statistics', b.dataset.del);
        showToast({ title: 'ลบรายการสถิติแล้ว', type: 'info' });
      } catch (err) {
        showToast({ title: 'ลบไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    })
  );
});

qs('#stat-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const matchId = qs('#st-match').value;
    if (!matchId) throw new Error('กรุณาเลือกแมตช์');
    const match = matches.find((m) => m.id === matchId);
    const playerId = qs('#st-player').value;
    const player = players.find((p) => p.id === playerId);
    await createRecord('statistics', {
      matchId,
      matchLabel: match ? `${match.teamAName} vs ${match.teamBName}` : matchId,
      playerId,
      playerName: player ? `#${player.jerseyNumber} ${player.fullName}` : 'Team Stat',
      category: qs('#st-cat').value,
      value: Number(qs('#st-val').value) || 1,
      note: qs('#st-note').value.trim(),
    });
    showToast({ title: 'บันทึกเหตุการณ์สถิติแล้ว', type: 'success' });
    qs('#st-note').value = '';
  } catch (err) {
    showToast({ title: 'บันทึกไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#btn-export-stats')?.addEventListener('click', () => {
  if (!stats.length) {
    showToast({ title: 'ไม่มีข้อมูลสถิติให้ส่งออก', type: 'warning' });
    return;
  }
  downloadCSV(
    `volleyball-stats-${new Date().toISOString().slice(0, 10)}.csv`,
    ['Match', 'Player', 'Category', 'Value', 'Note'],
    stats.map((s) => [s.matchLabel, s.playerName, s.category, s.value, s.note])
  );
  showToast({ title: 'ดาวน์โหลดไฟล์ CSV แล้ว', type: 'success' });
});
