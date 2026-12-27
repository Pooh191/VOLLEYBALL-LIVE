import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { renderStatusPill } from '../components/status-pill.js';
import { showToast } from '../components/toast.js';
import { GLOBAL_SESSION_ID, updateBroadcastState } from '../services/broadcast-service.js';
import { subscribeCollection, subscribeDocument } from '../services/db-service.js';
import { applyScoreDelta, computeSetWinState, performSetAction, undoLastScoreEvent } from '../services/score-engine.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({
  section: 'control',
  activeId: 'control-score',
  pageTitle: 'Live Score Control',
});

const params = new URLSearchParams(window.location.search);
let selectedMatchId = params.get('matchId') || '';
let unsubMatch = null;
let unsubEvents = null;
let currentMatch = null;

const matchSelect = qs('#score-match-select');

subscribeCollection('matches', (items) => {
  if (!matchSelect) return;
  const prev = selectedMatchId || matchSelect.value;
  matchSelect.innerHTML =
    `<option value="">-- เลือกแมตช์ที่ต้องการควบคุมคะแนน --</option>` +
    items
      .map(
        (m) =>
          `<option value="${escapeHTML(m.id)}">${escapeHTML(m.teamAName)} vs ${escapeHTML(m.teamBName)} (${escapeHTML(m.scoreA ?? 0)}-${escapeHTML(m.scoreB ?? 0)})</option>`
      )
      .join('');

  if (prev && items.some((x) => x.id === prev)) {
    matchSelect.value = prev;
    if (!currentMatch || currentMatch.id !== prev) bindMatch(prev);
  } else if (!prev && items.length && !selectedMatchId) {
    selectedMatchId = items[0].id;
    matchSelect.value = selectedMatchId;
    bindMatch(selectedMatchId);
  }
});

matchSelect?.addEventListener('change', () => {
  selectedMatchId = matchSelect.value;
  const url = new URL(window.location.href);
  if (selectedMatchId) url.searchParams.set('matchId', selectedMatchId);
  else url.searchParams.delete('matchId');
  window.history.replaceState({}, '', url);
  bindMatch(selectedMatchId);
});

async function bindMatch(matchId) {
  if (unsubMatch) { unsubMatch(); unsubMatch = null; }
  if (unsubEvents) { unsubEvents(); unsubEvents = null; }
  if (!matchId) {
    currentMatch = null;
    renderMatch(null);
    return;
  }

  unsubMatch = await subscribeDocument('matches', matchId, (m) => {
    currentMatch = m;
    renderMatch(m);
  });

  unsubEvents = await subscribeCollection(
    'scoreEvents',
    (events) => renderEvents(events),
    { where: [['matchId', '==', matchId]], orderBy: ['revision', 'desc'], limit: 25 }
  );
}

function renderMatch(m) {
  const statusMatch = qs('#score-match-status');
  const nameA = qs('#score-name-a');
  const nameB = qs('#score-name-b');
  const valA = qs('#score-val-a');
  const valB = qs('#score-val-b');
  const setsA = qs('#score-sets-a');
  const setsB = qs('#score-sets-b');
  const setNum = qs('#score-current-set');
  const revEl = qs('#score-revision-info');
  const callout = qs('#score-callout');
  const setHist = qs('#score-set-results');
  const panelA = qs('#panel-team-a');
  const panelB = qs('#panel-team-b');

  if (!m) {
    if (nameA) nameA.textContent = 'ยังไม่ได้เลือกแมตช์';
    if (nameB) nameB.textContent = 'ยังไม่ได้เลือกแมตช์';
    if (valA) valA.textContent = '—';
    if (valB) valB.textContent = '—';
    if (statusMatch) statusMatch.innerHTML = renderStatusPill('match', 'scheduled');
    return;
  }

  const calc = computeSetWinState(m);
  if (statusMatch) statusMatch.innerHTML = renderStatusPill('match', m.matchStatus || 'scheduled');
  if (nameA) nameA.textContent = m.teamAName || 'Team A';
  if (nameB) nameB.textContent = m.teamBName || 'Team B';
  if (valA) valA.textContent = String(m.scoreA ?? 0);
  if (valB) valB.textContent = String(m.scoreB ?? 0);
  if (setsA) setsA.textContent = `Sets Won: ${m.setsWonA ?? 0}`;
  if (setsB) setsB.textContent = `Sets Won: ${m.setsWonB ?? 0}`;
  if (setNum) setNum.textContent = `${m.currentSet ?? 1} / ${calc.rules.bestOf}`;
  if (revEl) revEl.textContent = `Rev: ${m.scoreRevision ?? 0} • Target: ${calc.target} pts`;

  if (panelA) {
    panelA.style.setProperty('--panel-accent', m.teamAColor || 'var(--team-a-color)');
    panelA.style.order = m.sidesSwapped ? '3' : '1';
  }
  if (panelB) {
    panelB.style.setProperty('--panel-accent', m.teamBColor || 'var(--team-b-color)');
    panelB.style.order = m.sidesSwapped ? '1' : '3';
  }

  if (callout) {
    if (m.matchStatus === 'completed' && m.winnerName) {
      callout.innerHTML = `<span class="badge badge--ready">WINNER: ${escapeHTML(m.winnerName)}</span>`;
    } else if (calc.matchPointTeam) {
      const wn = calc.matchPointTeam === 'A' ? m.teamAName : m.teamBName;
      callout.innerHTML = `<span class="badge badge--live">MATCH POINT: ${escapeHTML(wn)}</span>`;
    } else if (calc.setPointTeam) {
      const wn = calc.setPointTeam === 'A' ? m.teamAName : m.teamBName;
      callout.innerHTML = `<span class="badge badge--warning">SET POINT: ${escapeHTML(wn)}</span>`;
    } else if (calc.canWinA || calc.canWinB) {
      const wn = calc.canWinA ? m.teamAName : m.teamBName;
      callout.innerHTML = `<span class="badge badge--ready">SET COMPLETE: ${escapeHTML(wn)} (กด End Set)</span>`;
    } else {
      callout.innerHTML = '';
    }
  }

  if (setHist) {
    const res = Array.isArray(m.setResults) ? m.setResults : [];
    setHist.innerHTML = res.length
      ? res
          .map((s) => `<span class="badge badge--neutral tabular">Set ${s.set}: ${s.scoreA}-${s.scoreB}</span>`)
          .join(' ')
      : '<span class="text-xs text-muted">ยังไม่มีเซตที่จบ</span>';
  }
}

function renderEvents(events) {
  const tbody = qs('#score-events-tbody');
  if (!tbody) return;
  if (!events.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-muted">ยังไม่มีประวัติคะแนน</td></tr>`;
    return;
  }
  tbody.innerHTML = events
    .map(
      (e) => `
      <tr>
        <td class="mono text-xs">Rev #${escapeHTML(e.revision)}</td>
        <td><span class="badge ${e.eventType === 'undo' ? 'badge--warning' : 'badge--info'}">${escapeHTML(e.eventType)}</span></td>
        <td>${escapeHTML(e.team)}</td>
        <td class="tabular">${escapeHTML(e.previousScore?.A ?? '-')}-${escapeHTML(e.previousScore?.B ?? '-')} → <strong>${escapeHTML(e.newScore?.A ?? '-')}-${escapeHTML(e.newScore?.B ?? '-')}</strong></td>
        <td class="text-xs text-muted">${escapeHTML(e.userEmail || e.userId)}</td>
      </tr>
    `
    )
    .join('');
}

// Guard against rapid duplicate clicks
let busy = false;
async function runScoreOp(fn) {
  if (!selectedMatchId) {
    showToast({ title: 'กรุณาเลือกแมตช์ก่อน', type: 'warning' });
    return;
  }
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (err) {
    showToast({ title: 'ไม่สามารถอัปเดตคะแนน', message: err.message, type: 'danger', duration: 4500 });
  } finally {
    busy = false;
  }
}

qsa('[data-delta-team]').forEach((btn) => {
  btn.addEventListener('click', () =>
    runScoreOp(async () => {
      const team = btn.dataset.deltaTeam;
      const delta = Number(btn.dataset.deltaVal);
      await applyScoreDelta(selectedMatchId, team, delta);
    })
  );
});

qs('#btn-score-undo')?.addEventListener('click', () =>
  runScoreOp(async () => {
    await undoLastScoreEvent(selectedMatchId);
    showToast({ title: 'Undo สำเร็จ', message: 'สร้าง compensating event ใหม่โดยไม่ลบประวัติเดิม', type: 'info' });
  })
);

qsa('[data-set-action]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const action = btn.dataset.setAction;
    if (btn.dataset.requireConfirm === 'true') {
      const ok = await showConfirmDialog({
        title: `ยืนยัน: ${btn.textContent.trim()}`,
        message: 'ระบบจะบันทึกประวัติลง scoreEvents และอัปเดต Overlay ทันที',
        confirmText: 'ยืนยัน',
        tone: action === 'finish_match' ? 'danger' : 'warning',
      });
      if (!ok) return;
    }
    await runScoreOp(async () => {
      await performSetAction(selectedMatchId, action);
      showToast({ title: `ดำเนินการ ${btn.textContent.trim()} แล้ว`, type: 'success' });
    });
  });
});

// Separate Broadcast Status indicator
subscribeDocument('broadcastSessions', GLOBAL_SESSION_ID, (s) => {
  const el = qs('#score-broadcast-status');
  if (el) el.innerHTML = renderStatusPill('broadcast', s?.broadcastStatus || 'offline');
});

// 1-click push current match to OBS overlay
qs('#btn-score-push-obs')?.addEventListener('click', async () => {
  if (!selectedMatchId) return showToast({ title: 'กรุณาเลือกคู่แข่งขันก่อน', type: 'warning' });
  try {
    await updateBroadcastState(GLOBAL_SESSION_ID, { activeMatchId: selectedMatchId });
    showToast({ title: 'ส่งคู่นี้ขึ้น OBS Overlay แล้ว', message: 'หน้าสกอร์บอร์ดและหน้าเว็บผู้ชมจะสลับมาแสดงคู่นี้ทันที', type: 'success' });
  } catch (err) {
    showToast({ title: 'ส่งขึ้น OBS ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

// Optional keyboard shortcuts for fast scorekeeping
document.addEventListener('keydown', (e) => {
  if (!qs('#score-hotkey-toggle')?.checked) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === 'a') {
    runScoreOp(() => applyScoreDelta(selectedMatchId, 'A', 1));
  } else if (k === 'l') {
    runScoreOp(() => applyScoreDelta(selectedMatchId, 'B', 1));
  } else if (k === 'z') {
    runScoreOp(async () => {
      await undoLastScoreEvent(selectedMatchId);
      showToast({ title: 'ย้อนกลับคะแนนล่าสุดแล้ว', type: 'info', duration: 1500 });
    });
  }
});
