/**
 * Separate Match Status & Broadcast Status Definitions
 * STRICT RULE: Never merge or substitute Match Status with Broadcast Status.
 */

import { escapeHTML } from '../utils/dom.js';

export const MATCH_STATUSES = {
  scheduled: { label: 'รอแข่งขัน', tone: 'neutral' },
  preparing: { label: 'กำลังเตรียมสนาม', tone: 'info' },
  ready: { label: 'พร้อมแข่งขัน', tone: 'ready' },
  ongoing: { label: 'กำลังแข่งขัน', tone: 'ready' },
  paused: { label: 'พักการแข่งขัน', tone: 'warning' },
  set_break: { label: 'พักระหว่างเซต', tone: 'warning' },
  completed: { label: 'จบการแข่งขัน', tone: 'info' },
  cancelled: { label: 'ยกเลิก', tone: 'live' },
};

export const BROADCAST_STATUSES = {
  offline: { label: 'ยังไม่ถ่ายทอดสด', tone: 'neutral', pulse: false },
  connecting: { label: 'กำลังเชื่อมต่อสัญญาณ', tone: 'info', pulse: true },
  starting_soon: { label: 'กำลังจะเริ่มถ่ายทอดสด', tone: 'info', pulse: true },
  live: { label: 'กำลังถ่ายทอดสด', tone: 'live', pulse: true },
  paused: { label: 'พักสัญญาณชั่วคราว', tone: 'warning', pulse: false },
  reconnecting: { label: 'กำลังเชื่อมต่อใหม่', tone: 'warning', pulse: true },
  technical_difficulties: { label: 'สัญญาณขัดข้อง', tone: 'live', pulse: true },
  ended: { label: 'จบการถ่ายทอดสด', tone: 'neutral', pulse: false },
};

export function renderStatusPill(type, key) {
  const dict = type === 'broadcast' ? BROADCAST_STATUSES : MATCH_STATUSES;
  const info = dict[key] || { label: key, tone: 'neutral', pulse: false };
  const dotClass = info.pulse ? 'status-dot status-dot--pulse' : 'status-dot';
  return `<span class="badge badge--${info.tone}"><span class="${dotClass}" aria-hidden="true"></span>${escapeHTML(info.label)}</span>`;
}
