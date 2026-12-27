import { initAppShell } from '../components/shell.js';
import { showToast } from '../components/toast.js';
import { GLOBAL_SESSION_ID, updateBroadcastState } from '../services/broadcast-service.js';
import { subscribeCollection } from '../services/db-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'control', activeId: 'control-graphics', pageTitle: 'กราฟิกและลิงก์ OBS' });

const OVERLAYS = [
  { file: 'overlay/scoreboard.html', title: 'สกอร์บอร์ดหลัก (Main Scoreboard)', desc: 'ป้ายคะแนนสด + แถบประกาศ + ป้าย Set/Match Point (พื้นหลังใส)' },
  { file: 'overlay/announcement.html', title: 'แถบประกาศ (Announcement)', desc: 'แสดงข้อความประกาศจากหน้าปุ่มควบคุมด่วน (พื้นหลังใส)' },
  { file: 'overlay/starting-soon.html', title: 'กำลังจะเริ่มแข่งขัน (Starting Soon)', desc: 'หน้าจอก่อนเริ่มการแข่งขันพร้อมชื่อคู่แข่งขัน' },
  { file: 'overlay/lineup.html', title: 'รายชื่อนักกีฬา (Team Lineup)', desc: 'แสดงรายชื่อนักกีฬาทั้งสองทีมจากฐานข้อมูลจริง' },
  { file: 'overlay/player-profile.html', title: 'โปรไฟล์นักกีฬา (Player Profile)', desc: 'ป้ายแนะนำนักกีฬา รูป เบอร์ ตำแหน่ง ส่วนสูง (พื้นหลังใส)' },
  { file: 'overlay/timeout.html', title: 'เวลานอก (Timeout 30 วินาที)', desc: 'ป้ายเวลานอกพร้อมเวลานับถอยหลังอัตโนมัติ (พื้นหลังใส)' },
  { file: 'overlay/substitution.html', title: 'เปลี่ยนตัวนักกีฬา (Substitution)', desc: 'กราฟิกนักกีฬาออก → เข้า (พื้นหลังใส)' },
  { file: 'overlay/set-result.html', title: 'สรุปคะแนนแต่ละเซต (Set Result)', desc: 'หน้าจอพักระหว่างเซตแสดงคะแนนเซตที่จบแล้ว' },
  { file: 'overlay/winner.html', title: 'ประกาศทีมชนะ (Match Winner)', desc: 'สรุปผู้ชนะและผลคะแนนทุกเซต' },
  { file: 'overlay/ending.html', title: 'ปิดรายการ (Ending)', desc: 'หน้าจอขอบคุณผู้ชมก่อนจบการถ่ายทอดสด' },
];

let matches = [];
let teamsMap = {};
let players = [];

const sel = qs('#ov-match-select');
subscribeCollection('matches', (items) => {
  matches = items;
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = `<option value="">-- ใช้แมตช์ที่ Active จากหน้าควบคุม --</option>` +
    items.map((m) => `<option value="${escapeHTML(m.id)}">${escapeHTML(m.teamAName)} vs ${escapeHTML(m.teamBName)}</option>`).join('');
  sel.value = prev;
  renderOverlayList();
});

subscribeCollection('teams', (items) => {
  teamsMap = Object.fromEntries(items.map((t) => [t.id, t]));
});

subscribeCollection('players', (items) => {
  players = items;
  const opts = items
    .map((p) => `<option value="${escapeHTML(p.id)}">#${escapeHTML(p.jerseyNumber)} ${escapeHTML(p.fullName)} (${escapeHTML(teamsMap[p.teamId]?.name || '')})</option>`)
    .join('');
  ['#gfx-player-select', '#gfx-sub-out', '#gfx-sub-in'].forEach((id) => {
    const el = qs(id);
    if (!el) return;
    const label = el.options[0]?.textContent || '-- เลือกนักกีฬา --';
    el.innerHTML = `<option value="">${escapeHTML(label)}</option>${opts}`;
  });
});

sel?.addEventListener('change', renderOverlayList);

function getSelectedMatch() {
  return matches.find((m) => m.id === sel?.value) || matches.find((m) => m.matchStatus === 'ongoing') || matches[0] || null;
}

// Live Timeout controls
async function triggerTimeout(side) {
  const m = getSelectedMatch();
  const teamName = side === 'A' ? (m?.teamAName || 'ทีม A') : (m?.teamBName || 'ทีม B');
  try {
    await updateBroadcastState(GLOBAL_SESSION_ID, {
      timeout: { active: true, team: side, teamName, endsAtMs: Date.now() + 30000 },
    });
    showToast({ title: `แสดงเวลานอก: ${teamName}`, message: 'นับถอยหลัง 30 วินาทีบน Overlay แล้ว', type: 'success' });
  } catch (err) {
    showToast({ title: 'ส่งคำสั่งไม่สำเร็จ', message: err.message, type: 'danger' });
  }
}
qs('#btn-to-a')?.addEventListener('click', () => triggerTimeout('A'));
qs('#btn-to-b')?.addEventListener('click', () => triggerTimeout('B'));
qs('#btn-to-clear')?.addEventListener('click', async () => {
  try {
    await updateBroadcastState(GLOBAL_SESSION_ID, { timeout: { active: false } });
    showToast({ title: 'ซ่อนป้ายเวลานอกแล้ว', type: 'info' });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

// Player Profile controls
qs('#btn-pp-show')?.addEventListener('click', async () => {
  const p = players.find((x) => x.id === qs('#gfx-player-select')?.value);
  if (!p) return showToast({ title: 'กรุณาเลือกนักกีฬาก่อน', type: 'warning' });
  try {
    await updateBroadcastState(GLOBAL_SESSION_ID, {
      playerProfile: {
        active: true,
        fullName: p.fullName,
        jerseyNumber: p.jerseyNumber,
        position: p.position,
        height: p.height || null,
        photoUrl: p.photoUrl || '',
        teamName: teamsMap[p.teamId]?.name || '',
      },
    });
    showToast({ title: 'แสดงโปรไฟล์นักกีฬาแล้ว', message: p.fullName, type: 'success' });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});
qs('#btn-pp-clear')?.addEventListener('click', async () => {
  try {
    await updateBroadcastState(GLOBAL_SESSION_ID, { playerProfile: { active: false } });
    showToast({ title: 'ซ่อนโปรไฟล์นักกีฬาแล้ว', type: 'info' });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

// Substitution controls
qs('#btn-sub-show')?.addEventListener('click', async () => {
  const outP = players.find((x) => x.id === qs('#gfx-sub-out')?.value);
  const inP = players.find((x) => x.id === qs('#gfx-sub-in')?.value);
  if (!outP || !inP) return showToast({ title: 'กรุณาเลือกนักกีฬาออกและเข้าให้ครบ', type: 'warning' });
  try {
    await updateBroadcastState(GLOBAL_SESSION_ID, {
      substitution: {
        active: true,
        outLabel: `#${outP.jerseyNumber} ${outP.fullName}`,
        inLabel: `#${inP.jerseyNumber} ${inP.fullName}`,
      },
    });
    showToast({ title: 'แสดงกราฟิกเปลี่ยนตัวแล้ว', type: 'success' });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});
qs('#btn-sub-clear')?.addEventListener('click', async () => {
  try {
    await updateBroadcastState(GLOBAL_SESSION_ID, { substitution: { active: false } });
    showToast({ title: 'ซ่อนกราฟิกเปลี่ยนตัวแล้ว', type: 'info' });
  } catch (err) {
    showToast({ title: 'ไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

function renderOverlayList() {
  const host = qs('#ov-list');
  if (!host) return;
  const matchId = sel?.value || '';
  const origin = window.location.origin;
  const baseDir = window.location.pathname.replace(/\/control\/.*$/, '');

  host.innerHTML = OVERLAYS.map((o) => {
    const query = matchId ? `?matchId=${encodeURIComponent(matchId)}` : '';
    const fullUrl = `${origin}${baseDir}/${o.file}${query}`;
    return `
      <div class="card">
        <div class="card__body flex items-center justify-between gap-4 flex-wrap">
          <div style="min-width:220px; flex:1;">
            <h3>${escapeHTML(o.title)}</h3>
            <p class="text-sm text-muted">${escapeHTML(o.desc)}</p>
            <code class="text-xs mono" style="display:block; margin-top:6px; word-break:break-all; color:var(--brand-primary);">${escapeHTML(fullUrl)}</code>
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn btn-primary btn-sm" data-copy-url="${escapeHTML(fullUrl)}">คัดลอก URL</button>
            <a href="../${o.file}${query}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">เปิดดู</a>
          </div>
        </div>
      </div>
    `;
  }).join('');

  qsa('[data-copy-url]', host).forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copyUrl);
        showToast({ title: 'คัดลอก URL สำหรับ OBS แล้ว', message: 'วางใน Browser Source (1920 × 1080)', type: 'success' });
      } catch {
        showToast({ title: 'คัดลอกอัตโนมัติไม่สำเร็จ', message: 'กรุณาคัดลอก URL ด้วยตนเอง', type: 'warning' });
      }
    });
  });
}
renderOverlayList();
