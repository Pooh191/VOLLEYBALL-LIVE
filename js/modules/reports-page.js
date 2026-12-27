import { initAppShell } from '../components/shell.js';
import { showToast } from '../components/toast.js';
import { subscribeAuth } from '../services/auth-service.js';
import { subscribeCollection } from '../services/db-service.js';
import { downloadCSV } from '../utils/csv.js';
import { escapeHTML, qs } from '../utils/dom.js';

initAppShell({ section: 'admin', activeId: 'admin-reports', pageTitle: 'Reports & Audit History' });

let matches = [];
let logs = [];
let unsubLogs = null;

subscribeCollection('matches', (items) => {
  matches = items;
  const tbody = qs('#rep-matches-tbody');
  if (!tbody) return;
  tbody.innerHTML = items.length
    ? items
        .map(
          (m) => `
      <tr>
        <td>${escapeHTML(m.matchDate || '-')}</td>
        <td>${escapeHTML(m.teamAName)} vs ${escapeHTML(m.teamBName)}</td>
        <td class="tabular">${escapeHTML(m.setsWonA ?? 0)} - ${escapeHTML(m.setsWonB ?? 0)}</td>
        <td>${escapeHTML(m.winnerName || '-')}</td>
        <td>${escapeHTML(m.matchStatus || '-')}</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="5" class="text-muted">ยังไม่มีข้อมูลแมตช์</td></tr>`;
});

subscribeAuth(({ user, profile }) => {
  if (unsubLogs) {
    unsubLogs();
    unsubLogs = null;
  }
  const tbody = qs('#rep-logs-tbody');
  if (!user || !['super_admin', 'admin'].includes(profile?.role)) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="4" class="text-muted">ต้องเข้าสู่ระบบสิทธิ์ admin / super_admin เพื่อดู Audit Logs</td></tr>`;
    return;
  }

  subscribeCollection(
    'auditLogs',
    (items) => {
      logs = items;
      if (!tbody) return;
      tbody.innerHTML = items.length
        ? items
            .slice(0, 50)
            .map(
              (l) => `
          <tr>
            <td class="mono text-xs">${escapeHTML(l.action)}</td>
            <td class="mono text-xs">${escapeHTML(l.collection)}</td>
            <td class="mono text-xs">${escapeHTML(l.docId)}</td>
            <td>${escapeHTML(l.userEmail || l.userId)}</td>
          </tr>`
            )
            .join('')
        : `<tr><td colspan="4" class="text-muted">ยังไม่มี Audit Logs</td></tr>`;
    },
    { orderBy: ['createdAt', 'desc'], limit: 50 },
    () => {}
  ).then((u) => {
    unsubLogs = u;
  });
});

qs('#btn-export-matches')?.addEventListener('click', () => {
  if (!matches.length) return showToast({ title: 'ไม่มีข้อมูลแมตช์', type: 'warning' });
  downloadCSV(
    `volleyball-matches-${new Date().toISOString().slice(0, 10)}.csv`,
    ['Date', 'Time', 'Team A', 'Team B', 'Sets Won A', 'Sets Won B', 'Winner', 'Status'],
    matches.map((m) => [m.matchDate, m.matchTime, m.teamAName, m.teamBName, m.setsWonA, m.setsWonB, m.winnerName, m.matchStatus])
  );
});

qs('#btn-export-logs')?.addEventListener('click', () => {
  if (!logs.length) return showToast({ title: 'ไม่มีข้อมูล Audit Log', type: 'warning' });
  downloadCSV(
    `volleyball-audit-${new Date().toISOString().slice(0, 10)}.csv`,
    ['Action', 'Collection', 'Doc ID', 'User'],
    logs.map((l) => [l.action, l.collection, l.docId, l.userEmail || l.userId])
  );
});
