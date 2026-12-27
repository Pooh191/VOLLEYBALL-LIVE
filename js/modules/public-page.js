import { initPublicShell } from '../components/shell.js';
import { renderStatusPill } from '../components/status-pill.js';
import { getPositionLabel } from '../core/config.js';
import { GLOBAL_SESSION_ID } from '../services/broadcast-service.js';
import { subscribeCollection, subscribeDocument } from '../services/db-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

const activeId = document.body.dataset.navActive || 'public-home';
initPublicShell({ activeId });

let matches = [];
let tournaments = [];
let teams = [];
let players = [];
let activeSession = null;
let selectedCategory = 'ทั้งหมด';

function toEmbedUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com') && u.searchParams.get('v')) {
      return `https://www.youtube.com/embed/${u.searchParams.get('v')}`;
    }
    if (u.hostname.includes('youtu.be')) {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    }
    if (u.hostname.includes('youtube.com') && u.pathname.startsWith('/live/')) {
      return `https://www.youtube.com/embed/${u.pathname.split('/live/')[1]}`;
    }
    return '';
  } catch {
    return '';
  }
}

function renderMatchCard(m) {
  return `
    <article class="card">
      <div class="card__body flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            ${renderStatusPill('match', m.matchStatus || 'scheduled')}
            <span class="mono text-xs text-muted">${escapeHTML(m.matchDate || '')} ${escapeHTML(m.matchTime || '')}</span>
          </div>
          <h3 style="margin-top:8px;">${escapeHTML(m.teamAName || 'Team A')} <span class="text-muted">vs</span> ${escapeHTML(m.teamBName || 'Team B')}</h3>
          <p class="text-xs text-muted">${escapeHTML(m.tournamentName || '')} ${m.venue ? '• ' + escapeHTML(m.venue) : ''}</p>
        </div>
        <div style="text-align:right;">
          <div class="tabular" style="font-family:var(--font-display); font-size:1.75rem; font-weight:700;">
            ${escapeHTML(m.scoreA ?? 0)} - ${escapeHTML(m.scoreB ?? 0)}
          </div>
          <div class="text-xs text-muted tabular">Sets: ${escapeHTML(m.setsWonA ?? 0)} - ${escapeHTML(m.setsWonB ?? 0)}</div>
        </div>
      </div>
    </article>
  `;
}

function renderAll() {
  const activeMatch =
    matches.find((m) => m.id === activeSession?.activeMatchId) ||
    matches.find((m) => m.matchStatus === 'ongoing') ||
    null;

  const matchBadge = qs('#public-match-status');
  const castBadge = qs('#public-broadcast-status');
  if (matchBadge) matchBadge.innerHTML = renderStatusPill('match', activeMatch?.matchStatus || 'scheduled');
  if (castBadge) castBadge.innerHTML = renderStatusPill('broadcast', activeSession?.broadcastStatus || 'offline');

  // Home page live summary
  const homeLive = qs('#public-home-live');
  if (homeLive) {
    homeLive.innerHTML = activeMatch
      ? `
        <div class="flex gap-2 flex-wrap" style="justify-content:center;">
          ${renderStatusPill('match', activeMatch.matchStatus || 'scheduled')}
          ${renderStatusPill('broadcast', activeSession?.broadcastStatus || 'offline')}
        </div>
        <h2 style="font-size:1.35rem;">${escapeHTML(activeMatch.teamAName)} vs ${escapeHTML(activeMatch.teamBName)}</h2>
        <div class="tabular" style="font-family:var(--font-display); font-size:2.6rem; font-weight:700;">
          ${escapeHTML(activeMatch.scoreA ?? 0)} - ${escapeHTML(activeMatch.scoreB ?? 0)}
        </div>
        <div class="text-sm text-muted tabular">Set ${escapeHTML(activeMatch.currentSet ?? 1)} • Sets Won: ${escapeHTML(activeMatch.setsWonA ?? 0)} - ${escapeHTML(activeMatch.setsWonB ?? 0)}</div>
        <a href="./live.html" class="btn btn-primary btn-sm">เข้าชม Live Center</a>
      `
      : `
        <div class="flex gap-2 flex-wrap" style="justify-content:center;">
          ${renderStatusPill('match', 'scheduled')}
          ${renderStatusPill('broadcast', activeSession?.broadcastStatus || 'offline')}
        </div>
        <h2 style="font-size:1.25rem;">ยังไม่มีการแข่งขันที่กำลังถ่ายทอดสด</h2>
        <p class="text-sm text-muted">สร้างแมตช์ในหน้า Admin และเริ่มควบคุมคะแนนเพื่อแสดงผลสดที่นี่</p>
      `;
  }

  // Home upcoming & latest results
  const upEl = qs('#public-upcoming-list');
  if (upEl) {
    const up = matches.filter((m) => ['scheduled', 'preparing', 'ready', 'ongoing'].includes(m.matchStatus)).slice(0, 4);
    upEl.innerHTML = up.length
      ? up.map(renderMatchCard).join('')
      : `<div class="empty-state"><div class="empty-state__title">ยังไม่มีโปรแกรมการแข่งขัน</div></div>`;
  }

  const resEl = qs('#public-results-list');
  if (resEl) {
    const done = matches.filter((m) => m.matchStatus === 'completed').slice(0, 6);
    resEl.innerHTML = done.length
      ? done.map(renderMatchCard).join('')
      : `<div class="empty-state"><div class="empty-state__title">ยังไม่มีผลการแข่งขันที่จบแล้ว</div></div>`;
  }

  // Live center
  const liveHost = qs('#public-live-center');
  if (liveHost) {
    if (!activeMatch) {
      liveHost.innerHTML = `<div class="empty-state"><div class="empty-state__title">ยังไม่มีแมตช์ถ่ายทอดสดในขณะนี้</div><p class="empty-state__desc">เมื่อผู้ควบคุมเลือกแมตช์หรือกดเริ่มการแข่งขัน ข้อมูลสดจะแสดงที่นี่อัตโนมัติ</p></div>`;
    } else {
      const embed = toEmbedUrl(activeMatch.liveStreamUrl);
      const setChips = (activeMatch.setResults || [])
        .map((s) => `<span class="badge badge--neutral tabular">Set ${s.set}: ${s.scoreA}-${s.scoreB}</span>`)
        .join(' ');
      liveHost.innerHTML = `
        <div class="card">
          <div class="card__body flex gap-4" style="flex-direction:column; align-items:center; text-align:center;">
            ${
              embed
                ? `<div style="width:100%;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000;"><iframe src="${escapeHTML(embed)}" title="Live Stream" style="width:100%;height:100%;border:0;" allowfullscreen></iframe></div>`
                : `<div class="alert alert--info" style="width:100%;"><strong>ยังไม่ได้ระบุลิงก์วิดีโอ YouTube Live</strong>คุณยังสามารถติดตามคะแนนสดด้านล่างแบบ Real-time ได้</div>`
            }
            <div class="flex items-center justify-between gap-6 flex-wrap" style="width:100%; max-width:720px; padding:12px 0;">
              <div style="flex:1;min-width:140px;">
                <h2>${escapeHTML(activeMatch.teamAName)}</h2>
                <div class="tabular" style="font-family:var(--font-display);font-size:3.5rem;font-weight:700;color:${escapeHTML(activeMatch.teamAColor || 'var(--team-a-color)')};">${escapeHTML(activeMatch.scoreA ?? 0)}</div>
                <span class="badge badge--neutral tabular">Sets: ${escapeHTML(activeMatch.setsWonA ?? 0)}</span>
              </div>
              <div class="mono text-muted">SET ${escapeHTML(activeMatch.currentSet ?? 1)}</div>
              <div style="flex:1;min-width:140px;">
                <h2>${escapeHTML(activeMatch.teamBName)}</h2>
                <div class="tabular" style="font-family:var(--font-display);font-size:3.5rem;font-weight:700;color:${escapeHTML(activeMatch.teamBColor || 'var(--team-b-color)')};">${escapeHTML(activeMatch.scoreB ?? 0)}</div>
                <span class="badge badge--neutral tabular">Sets: ${escapeHTML(activeMatch.setsWonB ?? 0)}</span>
              </div>
            </div>
            <div class="flex gap-2 flex-wrap">${setChips}</div>
          </div>
        </div>
      `;
    }
  }

  // Schedule page (with real category filter!)
  const schedHost = qs('#public-schedule-list');
  if (schedHost) {
    const tCatMap = Object.fromEntries(tournaments.map((t) => [t.id, t.category || '']));
    const filtered = selectedCategory === 'ทั้งหมด'
      ? matches
      : matches.filter((m) => tCatMap[m.tournamentId] === selectedCategory);
    schedHost.innerHTML = filtered.length
      ? filtered.map(renderMatchCard).join('')
      : `<div class="empty-state"><div class="empty-state__title">${selectedCategory === 'ทั้งหมด' ? 'ยังไม่มีตารางการแข่งขัน' : 'ไม่พบคู่แข่งขันในประเภท ' + escapeHTML(selectedCategory)}</div></div>`;
  }

  // Standings page (computed strictly from completed matches!)
  const standBody = qs('#public-standings-tbody');
  if (standBody) {
    const map = {};
    teams.forEach((t) => {
      map[t.id] = { name: t.name, played: 0, won: 0, lost: 0, setsW: 0, setsL: 0 };
    });
    matches
      .filter((m) => m.matchStatus === 'completed')
      .forEach((m) => {
        if (!map[m.teamAId]) map[m.teamAId] = { name: m.teamAName, played: 0, won: 0, lost: 0, setsW: 0, setsL: 0 };
        if (!map[m.teamBId]) map[m.teamBId] = { name: m.teamBName, played: 0, won: 0, lost: 0, setsW: 0, setsL: 0 };
        const a = map[m.teamAId];
        const b = map[m.teamBId];
        a.played += 1; b.played += 1;
        a.setsW += Number(m.setsWonA) || 0; a.setsL += Number(m.setsWonB) || 0;
        b.setsW += Number(m.setsWonB) || 0; b.setsL += Number(m.setsWonA) || 0;
        if (m.winner === 'A' || (Number(m.setsWonA) || 0) > (Number(m.setsWonB) || 0)) { a.won += 1; b.lost += 1; }
        else { b.won += 1; a.lost += 1; }
      });
    const rows = Object.values(map).sort((x, y) => y.won - x.won || (y.setsW - y.setsL) - (x.setsW - x.setsL));
    standBody.innerHTML = rows.length
      ? rows
          .map(
            (r, i) => `
        <tr>
          <td class="mono">${i + 1}</td>
          <td><strong>${escapeHTML(r.name)}</strong></td>
          <td class="tabular">${r.played}</td>
          <td class="tabular">${r.won}</td>
          <td class="tabular">${r.lost}</td>
          <td class="tabular">${r.setsW} - ${r.setsL}</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="6" class="text-muted">ยังไม่มีข้อมูลทีมหรือผลการแข่งขัน</td></tr>`;
  }

  // Teams page
  const teamsHost = qs('#public-teams-list');
  if (teamsHost) {
    teamsHost.innerHTML = teams.length
      ? `<div class="grid-3">${teams
          .map(
            (t) => `
        <article class="card">
          <div class="card__body flex gap-3 items-center">
            <span style="width:10px;height:44px;border-radius:4px;background:${escapeHTML(t.color || '#2563eb')};"></span>
            ${t.logoUrl ? `<img src="${escapeHTML(t.logoUrl)}" alt="" width="44" height="44" style="border-radius:8px;object-fit:cover;" />` : ''}
            <div>
              <h3>${escapeHTML(t.name)}</h3>
              <p class="text-xs text-muted">${escapeHTML(t.school || '')} ${t.coach ? '• โค้ช ' + escapeHTML(t.coach) : ''}</p>
            </div>
          </div>
        </article>`
          )
          .join('')}</div>`
      : `<div class="empty-state"><div class="empty-state__title">ยังไม่มีข้อมูลทีม</div></div>`;
  }

  // Players page
  const playersHost = qs('#public-players-list');
  if (playersHost) {
    const tMap = Object.fromEntries(teams.map((t) => [t.id, t.name]));
    playersHost.innerHTML = players.length
      ? `<div class="table-wrap card"><table class="table"><thead><tr><th>เบอร์</th><th>ชื่อ</th><th>ทีม</th><th>ตำแหน่ง</th><th>ส่วนสูง</th></tr></thead><tbody>${players
          .map(
            (p) => `<tr><td class="mono">#${escapeHTML(p.jerseyNumber)}</td><td><strong>${escapeHTML(p.fullName)}</strong></td><td>${escapeHTML(tMap[p.teamId] || '-')}</td><td>${escapeHTML(getPositionLabel(p.position))}</td><td class="tabular">${p.height ? escapeHTML(p.height) + ' cm' : '-'}</td></tr>`
          )
          .join('')}</tbody></table></div>`
      : `<div class="empty-state"><div class="empty-state__title">ยังไม่มีข้อมูลนักกีฬา</div></div>`;
  }
}

subscribeCollection('tournaments', (items) => { tournaments = items; renderAll(); });
subscribeCollection('matches', (items) => { matches = items; renderAll(); });
subscribeCollection('teams', (items) => { teams = items; renderAll(); });
subscribeCollection('players', (items) => { players = items; renderAll(); });
subscribeDocument('broadcastSessions', GLOBAL_SESSION_ID, (s) => { activeSession = s; renderAll(); });
subscribeDocument('systemSettings', 'branding', (b) => {
  const strip = qs('#public-sponsor-strip');
  if (!strip || !Array.isArray(b?.sponsors)) return;
  const filled = b.sponsors.filter(Boolean);
  if (!filled.length) return;
  strip.innerHTML = filled
    .map((url, idx) => `<div class="sponsor-slot" style="display:flex;align-items:center;justify-content:center;padding:12px;"><img src="${escapeHTML(url)}" alt="ผู้สนับสนุน ${idx + 1}" style="max-height:56px;object-fit:contain;" /></div>`)
    .join('');
});

qsa('[data-filter-tabs]').forEach((group) => {
  const buttons = qsa('[role="tab"]', group);
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      buttons.forEach((b) => b.setAttribute('aria-selected', b === btn ? 'true' : 'false'));
      selectedCategory = btn.textContent.trim();
      const label = qs('[data-filter-label]');
      if (label) label.textContent = selectedCategory;
      renderAll();
    });
  });
});
