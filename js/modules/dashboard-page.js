import { initAppShell } from '../components/shell.js';
import { renderStatusPill } from '../components/status-pill.js';
import { subscribeCollection } from '../services/db-service.js';
import { escapeHTML, qs } from '../utils/dom.js';

initAppShell({
  section: 'admin',
  activeId: 'admin-dashboard',
  pageTitle: 'Admin Dashboard',
});

subscribeCollection('tournaments', (items) => {
  const el = qs('#kpi-tournaments');
  if (el) el.textContent = String(items.length);
});

subscribeCollection('teams', (items) => {
  const el = qs('#kpi-teams');
  if (el) el.textContent = String(items.length);
});

subscribeCollection('players', (items) => {
  const el = qs('#kpi-players');
  if (el) el.textContent = String(items.length);
});

subscribeCollection('matches', (items) => {
  const ongoing = items.filter((m) => m.matchStatus === 'ongoing').length;
  const el = qs('#kpi-ongoing');
  if (el) el.textContent = String(ongoing);

  const list = qs('#dashboard-matches-body');
  const empty = qs('#dashboard-matches-empty');
  const table = qs('#dashboard-matches-table');
  if (!list || !empty || !table) return;

  if (!items.length) {
    empty.hidden = false;
    table.hidden = true;
    return;
  }

  empty.hidden = true;
  table.hidden = false;
  list.innerHTML = items
    .slice(0, 8)
    .map(
      (m) => `
      <tr>
        <td><strong>${escapeHTML(m.teamAName || 'Team A')}</strong> vs <strong>${escapeHTML(m.teamBName || 'Team B')}</strong></td>
        <td class="tabular">${escapeHTML(m.scoreA ?? 0)} - ${escapeHTML(m.scoreB ?? 0)} <span class="text-xs text-muted">(Set ${escapeHTML(m.currentSet ?? 1)})</span></td>
        <td class="tabular">${escapeHTML(m.setsWonA ?? 0)} - ${escapeHTML(m.setsWonB ?? 0)}</td>
        <td>${renderStatusPill('match', m.matchStatus || 'scheduled')}</td>
        <td>
          <a class="btn btn-secondary btn-sm" href="../control/score.html?matchId=${encodeURIComponent(m.id)}">ควบคุมคะแนน</a>
        </td>
      </tr>
    `
    )
    .join('');
});
