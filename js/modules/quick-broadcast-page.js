import { initAppShell } from '../components/shell.js';
import { showConfirmDialog } from '../components/modal.js';
import { renderStatusPill } from '../components/status-pill.js';
import { showToast } from '../components/toast.js';
import { ANNOUNCEMENT_PRESETS } from '../core/config.js';
import { clearAnnouncement, GLOBAL_SESSION_ID, sendAnnouncement, updateBroadcastState } from '../services/broadcast-service.js';
import { subscribeCollection, subscribeDocument, updateRecord } from '../services/db-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({
  section: 'control',
  activeId: 'control-quick',
  pageTitle: 'Quick Broadcast (Student Mode)',
});

const params = new URLSearchParams(window.location.search);
let activeMatchId = params.get('matchId') || '';

const matchSelect = qs('#qb-match-select');
subscribeCollection('matches', (items) => {
  if (!matchSelect) return;
  if (!items.length) {
    matchSelect.innerHTML = `<option value="">-- ยังไม่มีคู่แข่งขัน (สร้างที่เมนูจัดการคู่แข่งขันหรือหน้ากดคะแนน) --</option>`;
    const mEl = qs('#qb-match-status');
    if (mEl) mEl.innerHTML = renderStatusPill('match', 'scheduled');
    return;
  }
  matchSelect.innerHTML = `<option value="">-- เลือกคู่แข่งขันที่จะผูกกับ Overlay --</option>` +
    items.map((m) => `<option value="${escapeHTML(m.id)}">${escapeHTML(m.teamAName)} vs ${escapeHTML(m.teamBName)}</option>`).join('');
  if (activeMatchId && items.some((x) => x.id === activeMatchId)) {
    matchSelect.value = activeMatchId;
  } else if (!activeMatchId) {
    activeMatchId = items[0].id;
    matchSelect.value = activeMatchId;
  }
  const m = items.find((x) => x.id === activeMatchId);
  const mEl = qs('#qb-match-status');
  if (mEl) mEl.innerHTML = renderStatusPill('match', m?.matchStatus || 'scheduled');
});

matchSelect?.addEventListener('change', async () => {
  activeMatchId = matchSelect.value;
  if (activeMatchId) {
    try {
      await updateBroadcastState(GLOBAL_SESSION_ID, { activeMatchId });
      showToast({ title: 'ผูกแมตช์กับ Overlay แล้ว', type: 'success', duration: 2000 });
    } catch (err) {
      showToast({ title: 'ไม่สามารถอัปเดต Overlay', message: err.message, type: 'danger' });
    }
  }
});

subscribeDocument('broadcastSessions', GLOBAL_SESSION_ID, (s) => {
  const bEl = qs('#qb-broadcast-status');
  const aEl = qs('#qb-announcement-preview');
  const aText = qs('#qb-announcement-text');
  if (bEl) bEl.innerHTML = renderStatusPill('broadcast', s?.broadcastStatus || 'offline');
  if (aEl && aText) {
    const active = s?.announcement?.active && s?.announcement?.text;
    aEl.hidden = !active;
    aText.textContent = active ? s.announcement.text : '';
    if (active && s.announcement.color) aEl.style.borderLeftColor = s.announcement.color;
  }
  if (s?.activeMatchId && !activeMatchId && matchSelect) {
    activeMatchId = s.activeMatchId;
    matchSelect.value = activeMatchId;
  }
});

const ACTIONS = {
  start_match: { label: 'เริ่มการแข่งขัน', matchStatus: 'ongoing' },
  pause_match: { label: 'พักการแข่งขัน', matchStatus: 'paused' },
  please_wait: { label: 'รอสักครู่', announcement: 'กรุณารอสักครู่' },
  prepare_match: { label: 'เตรียมการแข่งขัน', matchStatus: 'preparing' },
  set_break: { label: 'พักระหว่างเซต', matchStatus: 'set_break', announcement: 'พักระหว่างเซต' },
  resume_live: { label: 'กลับมาถ่ายทอดสด', broadcastStatus: 'live', announcement: 'การถ่ายทอดสดกลับมาดำเนินการแล้ว' },
  tech_diff: { label: 'สัญญาณขัดข้อง', broadcastStatus: 'technical_difficulties', announcement: 'กำลังดำเนินการแก้ไขสัญญาณถ่ายทอดสด' },
  apology: { label: 'ขออภัยในความไม่สะดวก', announcement: 'ขออภัยในความไม่สะดวก' },
  end_match: {
    label: 'จบการแข่งขัน',
    matchStatus: 'completed',
    confirm: {
      title: 'ยืนยันจบการแข่งขัน?',
      message: 'จะเปลี่ยน Match Status เป็น Completed โดยไม่หยุดสตรีม OBS',
      confirmText: 'ยืนยัน',
      tone: 'warning',
    },
  },
  end_broadcast: {
    label: 'จบการถ่ายทอดสด',
    broadcastStatus: 'ended',
    confirm: {
      title: 'ยืนยันจบการถ่ายทอดสด?',
      message: 'จะเปลี่ยน Broadcast Status เป็น Ended เพื่อให้ Overlay แสดงหน้าปิดรายการ',
      confirmText: 'ยืนยันจบการถ่ายทอดสด',
      tone: 'danger',
    },
  },
};

qsa('[data-qb-action]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const cfg = ACTIONS[btn.dataset.qbAction];
    if (!cfg) return;
    if (cfg.confirm) {
      const ok = await showConfirmDialog(cfg.confirm);
      if (!ok) return;
    }
    try {
      if (cfg.matchStatus && activeMatchId) {
        await updateRecord('matches', activeMatchId, { matchStatus: cfg.matchStatus });
      }
      if (cfg.broadcastStatus) {
        await updateBroadcastState(GLOBAL_SESSION_ID, {
          broadcastStatus: cfg.broadcastStatus,
          activeMatchId,
        });
      }
      if (cfg.announcement) {
        await sendAnnouncement(GLOBAL_SESSION_ID, { text: cfg.announcement, durationSec: 0 });
      }
      qsa('[data-qb-action]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      showToast({ title: `อัปเดตแล้ว: ${cfg.label}`, message: 'ซิงก์ไปยัง OBS Overlay และหน้าสาธารณะเรียบร้อย', type: 'success' });
    } catch (err) {
      showToast({ title: 'ส่งคำสั่งไม่สำเร็จ', message: err.message, type: 'danger', duration: 4500 });
    }
  });
});

const presetGrid = qs('#qb-preset-grid');
if (presetGrid) {
  presetGrid.innerHTML = ANNOUNCEMENT_PRESETS.map(
    (msg) => `<button type="button" class="preset-btn" data-preset-text="${escapeHTML(msg)}">${escapeHTML(msg)}</button>`
  ).join('');
  qsa('[data-preset-text]', presetGrid).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.presetText;
      qs('#qb-custom-text').value = text;
      try {
        await sendAnnouncement(GLOBAL_SESSION_ID, {
          text,
          color: qs('#qb-custom-color')?.value || '#f59e0b',
          durationSec: Number(qs('#qb-custom-duration')?.value) || 10,
        });
        showToast({ title: 'แสดงประกาศบน Overlay แล้ว', type: 'success' });
      } catch (err) {
        showToast({ title: 'ส่งประกาศไม่สำเร็จ', message: err.message, type: 'danger' });
      }
    });
  });
}

qs('#qb-send-custom')?.addEventListener('click', async () => {
  const text = qs('#qb-custom-text')?.value.trim();
  if (!text) return showToast({ title: 'กรุณาพิมพ์ข้อความประกาศ', type: 'warning' });
  try {
    await sendAnnouncement(GLOBAL_SESSION_ID, {
      text,
      color: qs('#qb-custom-color')?.value || '#f59e0b',
      durationSec: Number(qs('#qb-custom-duration')?.value) || 10,
    });
    showToast({ title: 'ส่งข้อความประกาศไปยัง Overlay แล้ว', type: 'success' });
  } catch (err) {
    showToast({ title: 'ส่งประกาศไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});

qs('#qb-clear-announcement')?.addEventListener('click', async () => {
  try {
    await clearAnnouncement(GLOBAL_SESSION_ID);
    showToast({ title: 'ล้างข้อความประกาศแล้ว', message: 'กลับสู่หน้าจอหลัก (Scoreboard)', type: 'info' });
  } catch (err) {
    showToast({ title: 'ล้างประกาศไม่สำเร็จ', message: err.message, type: 'danger' });
  }
});
