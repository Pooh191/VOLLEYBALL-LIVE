import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { renderStatusPill } from '../components/status-pill.js';
import { showToast } from '../components/toast.js';
import { GLOBAL_SESSION_ID, updateBroadcastState } from '../services/broadcast-service.js';
import { createRecord, subscribeCollection, subscribeDocument } from '../services/db-service.js';
import { applyScoreDelta, computeSetWinState, performSetAction, undoLastScoreEvent } from '../services/score-engine.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({
  section: 'control',
  activeId: 'control-score',
  pageTitle: 'ควบคุมคะแนนสด',
});

const params = new URLSearchParams(window.location.search);
let selectedMatchId = params.get('matchId') || '';
let unsubMatch = null;
let unsubEvents = null;
let bindSeq = 0;
let currentMatch = null;
let teamsList = [];
let tournamentsList = [];

const matchSelect = qs('#score-match-select');
const emptyBanner = qs('#score-empty-banner');
const quickMatchForm = qs('#quick-match-form');
const quickMatchFallback = qs('#quick-match-fallback');

function syncEmptyBanner(matchCount) {
  if (!emptyBanner) return;
  const noMatches = matchCount === 0;
  emptyBanner.hidden = !noMatches;
  if (!noMatches) return;

  const countEl = qs('#score-team-count');
  if (countEl) countEl.textContent = String(teamsList.length);

  const hasTwoTeams = teamsList.length >= 2;
  if (quickMatchForm) quickMatchForm.hidden = !hasTwoTeams;
  if (quickMatchFallback) quickMatchFallback.hidden = hasTwoTeams;

  if (hasTwoTeams) {
    const selA = qs('#qm-team-a');
    const selB = qs('#qm-team-b');
    const opts = teamsList
      .map((t) => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.name)}</option>`)
      .join('');
    if (selA) {
      const prevA = selA.value;
      selA.innerHTML = opts;
      selA.value = prevA && teamsList.some((t) => t.id === prevA) ? prevA : teamsList[0].id;
    }
    if (selB) {
      const prevB = selB.value;
      selB.innerHTML = opts;
      selB.value = prevB && teamsList.some((t) => t.id === prevB) ? prevB : teamsList[1].id;
    }
  }
}

let lastMatchesCount = 0;
subscribeCollection('tournaments', (items) => {
  tournamentsList = items;
});

subscribeCollection('teams', (items) => {
  teamsList = items;
  syncEmptyBanner(lastMatchesCount);
});

subscribeCollection('matches', (items) => {
  lastMatchesCount = items.length;
  syncEmptyBanner(items.length);
  if (!matchSelect) return;

  if (!items.length) {
    matchSelect.innerHTML = `<option value="">-- ยังไม่มีคู่แข่งขัน (สร้างด้านบนหรือที่เมนูจัดการคู่แข่งขัน) --</option>`;
    selectedMatchId = '';
    bindMatch('');
    return;
  }

  const prev = selectedMatchId || matchSelect.value;
  matchSelect.innerHTML =
    `<option value="">-- เลือกคู่แข่งขันที่ต้องการกดคะแนน --</option>` +
    items
      .map(
        (m) =>
          `<option value="${escapeHTML(m.id)}">${escapeHTML(m.teamAName)} vs ${escapeHTML(m.teamBName)} (${escapeHTML(m.scoreA ?? 0)}-${escapeHTML(m.scoreB ?? 0)})</option>`
      )
      .join('');

  if (prev && items.some((x) => x.id === prev)) {
    selectedMatchId = prev;
    matchSelect.value = prev;
    if (!currentMatch || currentMatch.id !== prev) bindMatch(prev);
  } else {
    selectedMatchId = items[0].id;
    matchSelect.value = selectedMatchId;
    bindMatch(selectedMatchId);
  }
});

// 1-click Quick Match creation directly from Score Control page
quickMatchForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const teamAId = qs('#qm-team-a')?.value;
  const teamBId = qs('#qm-team-b')?.value;
  if (!teamAId || !teamBId || teamAId === teamBId) {
    return showToast({ title: 'เลือกทีมไม่ถูกต้อง', message: 'กรุณาเลือกทีม A และทีม B ที่ไม่ซ้ำกัน', type: 'warning' });
  }
  const tA = teamsList.find((t) => t.id === teamAId) || {};
  const tB = teamsList.find((t) => t.id === teamBId) || {};
  const tmt = tournamentsList[0] || {};
  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);

  const btn = qs('#qm-submit');
  btn.disabled = true;
  btn.textContent = 'กำลังสร้างคู่แข่งขัน...';
  try {
    const newId = await createRecord('matches', {
      tournamentId: tmt.id || '',
      tournamentName: tmt.name || '',
      teamAId,
      teamAName: tA.name || 'ทีม A',
      teamAShort: tA.shortName || tA.name || 'TEAM A',
      teamAColor: tA.color || '#2563eb',
      teamALogo: tA.logoUrl || '',
      teamBId,
      teamBName: tB.name || 'ทีม B',
      teamBShort: tB.shortName || tB.name || 'TEAM B',
      teamBColor: tB.color || '#e11d48',
      teamBLogo: tB.logoUrl || '',
      matchDate: today,
      matchTime: nowTime,
      venue: tmt.venue || '',
      court: 'สนาม 1',
      referees: '',
      liveStreamUrl: '',
      bestOf: 5,
      regularSetPoints: 25,
      finalSetPoints: 15,
      winBy: 2,
      matchStatus: 'ongoing',
      currentSet: 1,
      scoreA: 0,
      scoreB: 0,
      setsWonA: 0,
      setsWonB: 0,
      setResults: [],
      scoreRevision: 0,
      sidesSwapped: false,
    });
    selectedMatchId = newId;
    const url = new URL(window.location.href);
    url.searchParams.set('matchId', newId);
    window.history.replaceState({}, '', url);
    updateBroadcastState(GLOBAL_SESSION_ID, { activeMatchId: newId }).catch(() => {});
    bindMatch(newId);
    showToast({
      title: 'สร้างคู่แข่งขันและเปิดใช้งานแล้ว!',
      message: `${tA.name} vs ${tB.name}`,
      type: 'success',
    });
  } catch (err) {
    showToast({
      title: 'สร้างคู่แข่งขันไม่สำเร็จ',
      message: err.message,
      type: 'danger',
      duration: 5000,
    });
  } finally {
    btn.disabled = false;
    btn.textContent = 'สร้างคู่และเริ่มกดคะแนน';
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
  const mySeq = ++bindSeq;
  if (unsubMatch) { unsubMatch(); unsubMatch = null; }
  if (unsubEvents) { unsubEvents(); unsubEvents = null; }
  if (!matchId) {
    currentMatch = null;
    renderMatch(null);
    renderEvents([]);
    return;
  }

  const uM = await subscribeDocument('matches', matchId, (m) => {
    if (mySeq !== bindSeq) return;
    currentMatch = m;
    renderMatch(m);
  });
  if (mySeq !== bindSeq) { uM(); return; }
  unsubMatch = uM;

  // Query by matchId only and sort client-side so score history works even without composite indexes
  const uE = await subscribeCollection(
    'scoreEvents',
    (events) => {
      if (mySeq !== bindSeq) return;
      const sorted = [...events]
        .sort((a, b) => (Number(b.revision) || 0) - (Number(a.revision) || 0))
        .slice(0, 25);
      renderEvents(sorted);
    },
    { where: [['matchId', '==', matchId]] }
  );
  if (mySeq !== bindSeq) { uE(); return; }
  unsubEvents = uE;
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
    if (nameA) nameA.textContent = 'ยังไม่ได้เลือกคู่แข่งขัน';
    if (nameB) nameB.textContent = 'ยังไม่ได้เลือกคู่แข่งขัน';
    if (valA) valA.textContent = '—';
    if (valB) valB.textContent = '—';
    if (setsA) setsA.textContent = 'Sets Won: 0';
    if (setsB) setsB.textContent = 'Sets Won: 0';
    if (setNum) setNum.textContent = '— / 5';
    if (revEl) revEl.textContent = 'Rev: 0';
    if (callout) callout.innerHTML = '';
    if (setHist) setHist.innerHTML = '';
    if (statusMatch) statusMatch.innerHTML = renderStatusPill('match', 'scheduled');
    return;
  }

  const calc = computeSetWinState(m);
  if (statusMatch) statusMatch.innerHTML = renderStatusPill('match', m.matchStatus || 'scheduled');
  if (nameA) nameA.textContent = m.teamAName || 'ทีม A';
  if (nameB) nameB.textContent = m.teamBName || 'ทีม B';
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
      callout.innerHTML = `<span class="badge badge--ready">ครบคะแนนเซต: ${escapeHTML(wn)} (กดจบเซต)</span>`;
    } else {
      callout.innerHTML = '';
    }
  }

  if (setHist) {
    const res = Array.isArray(m.setResults) ? m.setResults : [];
    setHist.innerHTML = res.length
      ? res
          .map((s) => `<span class="badge badge--neutral tabular">เซต ${s.set}: ${s.scoreA}-${s.scoreB}</span>`)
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

let busy = false;
async function runScoreOp(fn) {
  if (!selectedMatchId) {
    showToast({
      title: 'ยังไม่ได้เลือกคู่แข่งขัน',
      message: 'กดสร้างคู่แข่งขันด้านบน หรือเลือกคู่ที่เมนูจัดการคู่แข่งขันก่อน',
      type: 'warning',
    });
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
    showToast({ title: 'ย้อนกลับคะแนนสำเร็จ', message: 'สร้างเหตุการณ์ย้อนกลับใหม่โดยไม่ลบประวัติเดิม', type: 'info' });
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

subscribeDocument('broadcastSessions', GLOBAL_SESSION_ID, (s) => {
  const el = qs('#score-broadcast-status');
  if (el) el.innerHTML = renderStatusPill('broadcast', s?.broadcastStatus || 'offline');
});

qs('#btn-score-push-obs')?.addEventListener('click', async () => {
  if (!selectedMatchId) return showToast({ title: 'กรุณาเลือกคู่แข่งขันก่อน', type: 'warning' });
  try {
    await updateBroadcastState(GLOBAL_SESSION_ID, { activeMatchId: selectedMatchId });
    showToast({ title: 'ส่งคู่นี้ขึ้น OBS Overlay แล้ว', message: 'หน้าสกอร์บอร์ดและหน้าเว็บผู้ชมจะสลับมาแสดงคู่นี้ทันที', type: 'success' });
  } catch (err) {
    showToast({ title: 'ส่งขึ้น OBS ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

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
