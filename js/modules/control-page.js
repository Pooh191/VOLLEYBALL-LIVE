import { initAppShell } from '../components/shell.js';
import { renderStatusPill } from '../components/status-pill.js';
import { showToast } from '../components/toast.js';
import { STANDARD_SCENES, STUDENT_WORKFLOW_STEPS } from '../core/config.js';
import { GLOBAL_SESSION_ID, updateBroadcastState } from '../services/broadcast-service.js';
import { subscribeCollection, subscribeDocument } from '../services/db-service.js';
import { obsBridge } from '../services/obs-bridge-client.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({
  section: 'control',
  activeId: 'control-index',
  pageTitle: 'ศูนย์ควบคุมการถ่ายทอดสด',
});

// Check live OBS connection status (Direct browser or Bridge mode)
obsBridge.status(false)
  .then((res) => {
    const el = qs('#ctrl-obs-label');
    if (!el) return;
    if (res?.obs?.connected) el.textContent = 'เชื่อมต่อ OBS แล้ว';
    else el.textContent = 'กดตั้งค่าเพื่อเชื่อมต่อตรง';
  })
  .catch(() => {
    const el = qs('#ctrl-obs-label');
    if (el) el.textContent = 'ยังไม่เชื่อมต่อ OBS';
  });

let activeMatchId = '';
let activeScene = 'Starting Soon';

subscribeDocument('broadcastSessions', GLOBAL_SESSION_ID, (s) => {
  const bPill = qs('#control-broadcast-status');
  if (bPill) bPill.innerHTML = renderStatusPill('broadcast', s?.broadcastStatus || 'offline');
  if (s?.activeMatchId) activeMatchId = s.activeMatchId;
  if (s?.activeScene) {
    activeScene = s.activeScene;
    const lbl = qs('#preview-scene-label');
    if (lbl) lbl.textContent = activeScene;
  }
});

subscribeCollection('matches', (items) => {
  const m = items.find((x) => x.id === activeMatchId) || items.find((x) => x.matchStatus === 'ongoing') || items[0] || null;
  const mPill = qs('#control-match-status');
  if (mPill) mPill.innerHTML = renderStatusPill('match', m?.matchStatus || 'scheduled');
  const titleEl = qs('#ctrl-match-label');
  if (titleEl) titleEl.textContent = m ? `${m.teamAName} vs ${m.teamBName}` : 'ยังไม่มีแมตช์';
  const bugA = qs('#ctrl-bug-a');
  const bugB = qs('#ctrl-bug-b');
  const bugSA = qs('#ctrl-bug-sa');
  const bugSB = qs('#ctrl-bug-sb');
  if (m) {
    if (bugA) bugA.textContent = m.teamAShort || m.teamAName || 'TEAM A';
    if (bugB) bugB.textContent = m.teamBShort || m.teamBName || 'TEAM B';
    if (bugSA) bugSA.textContent = String(m.scoreA ?? 0);
    if (bugSB) bugSB.textContent = String(m.scoreB ?? 0);
  }
});

const sceneContainer = qs('#control-scene-list');
if (sceneContainer) {
  sceneContainer.innerHTML = STANDARD_SCENES.slice(0, 8)
    .map(
      (s, idx) => `
    <button type="button" class="scene-card ${idx === 0 ? 'is-active' : ''}" data-scene-id="${escapeHTML(s.id)}" data-scene-name="${escapeHTML(s.name)}">
      <div class="scene-card__thumb">${escapeHTML(s.id.toUpperCase())}</div>
      <div class="scene-card__name">${escapeHTML(s.name)}</div>
      <span class="text-xs text-muted">${escapeHTML(s.note)}</span>
    </button>
  `
    )
    .join('');

  qsa('[data-scene-id]', sceneContainer).forEach((btn) => {
    btn.addEventListener('click', async () => {
      qsa('[data-scene-id]', sceneContainer).forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      const name = btn.dataset.sceneName;
      const label = qs('#preview-scene-label');
      if (label) label.textContent = name;
      try {
        await updateBroadcastState(GLOBAL_SESSION_ID, { activeScene: name });
        showToast({ title: 'เปลี่ยน Scene ใน Broadcast State แล้ว', message: name, type: 'success', duration: 2000 });
      } catch (err) {
        showToast({ title: 'บันทึก Scene ไม่สำเร็จ', message: err.message, type: 'warning', duration: 2600 });
      }
    });
  });
}

const tabButtons = qsa('[role="tab"]');
tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetId = btn.getAttribute('aria-controls');
    tabButtons.forEach((b) => b.setAttribute('aria-selected', b === btn ? 'true' : 'false'));
    qsa('[role="tabpanel"]').forEach((panel) => {
      panel.hidden = panel.id !== targetId;
    });
  });
});

const WORKFLOW_KEY = 'vl_student_workflow_p01';
let checked = {};
try { checked = JSON.parse(localStorage.getItem(WORKFLOW_KEY) || '{}'); } catch { checked = {}; }

const workflowEl = qs('#student-workflow-list');
function renderWorkflow() {
  if (!workflowEl) return;
  let doneCount = 0;
  workflowEl.innerHTML = STUDENT_WORKFLOW_STEPS.map((step, i) => {
    const isDone = Boolean(checked[i]);
    if (isDone) doneCount += 1;
    return `
      <li>
        <label class="workflow-item ${isDone ? 'is-done' : ''}">
          <input type="checkbox" data-wf-idx="${i}" ${isDone ? 'checked' : ''} />
          <span class="workflow-item__num">${String(i + 1).padStart(2, '0')}</span>
          <span class="workflow-item__text text-sm">${escapeHTML(step)}</span>
        </label>
      </li>
    `;
  }).join('');
  const counter = qs('#workflow-progress-text');
  if (counter) counter.textContent = `ความคืบหน้า ${doneCount} / ${STUDENT_WORKFLOW_STEPS.length} ขั้นตอน`;
  qsa('[data-wf-idx]', workflowEl).forEach((cb) => {
    cb.addEventListener('change', () => {
      checked[cb.dataset.wfIdx] = cb.checked;
      try { localStorage.setItem(WORKFLOW_KEY, JSON.stringify(checked)); } catch {}
      renderWorkflow();
    });
  });
}
renderWorkflow();

qs('#btn-reset-workflow')?.addEventListener('click', () => {
  checked = {};
  try { localStorage.removeItem(WORKFLOW_KEY); } catch {}
  renderWorkflow();
  showToast({ title: 'รีเซ็ต Checklist แล้ว', type: 'info', duration: 1800 });
});
