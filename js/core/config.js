/**
 * VOLLEYBALL LIVE — Core System Configuration (Phase 01 Foundation)
 * No secrets, API keys, passwords, or stream keys may ever be stored here.
 */

export const APP_CONFIG = {
  appName: 'VOLLEYBALL LIVE',
  appSubtitle: 'Student Sports Broadcast & Tournament System',
  currentPhase: 1,
  environment: 'DEV', // DEV | PRACTICE | PROD (Environment isolation boundary)
  version: '0.1.0-phase01',
  defaultObsEndpoint: '127.0.0.1:4455',
  defaultOverlayResolution: '1920 × 1080',
  defaultBrand: {
    mode: 'dark',
    graphicTheme: 'broadcast-sky',
    primary: '#0ea5e9',
    secondary: '#6366f1',
    accent: '#f59e0b',
    teamA: '#2563eb',
    teamB: '#e11d48',
    fontFamily: 'IBM Plex Sans Thai',
  },
};

export const ROLES = [
  { id: 'super_admin', label: 'ผู้ดูแลสูงสุด', desc: 'จัดการระบบทั้งหมด ผู้ใช้ และกำหนดสิทธิ์' },
  { id: 'admin', label: 'ผู้ดูแลระบบ', desc: 'จัดการรายการแข่งขัน ทีม นักกีฬา และแมตช์' },
  { id: 'producer', label: 'ผู้กำกับถ่ายทอดสด', desc: 'ควบคุมถ่ายทอดสด ฉาก (Scene) และ OBS' },
  { id: 'scorekeeper', label: 'ผู้บันทึกคะแนน', desc: 'เพิ่ม/ลดคะแนน ย้อนกลับ และเปลี่ยนเซต' },
  { id: 'graphics', label: 'ผู้ควบคุมกราฟิก', desc: 'ควบคุมกราฟิกและข้อความประกาศสด' },
  { id: 'statistician', label: 'ผู้บันทึกสถิติ', desc: 'บันทึกและสรุปสถิติการแข่งขัน' },
  { id: 'commentator', label: 'ผู้บรรยาย', desc: 'ดูข้อมูลการแข่งขัน ทีม นักกีฬา และสถิติ' },
  { id: 'viewer', label: 'ผู้ชมทั่วไป', desc: 'ดูข้อมูลสาธารณะเท่านั้น' },
];

export function getRoleLabel(roleId) {
  return ROLES.find((r) => r.id === roleId)?.label || roleId || 'ยังไม่เข้าสู่ระบบ';
}

export const PLAYER_POSITIONS = [
  { id: 'Outside Hitter', label: 'หัวเสา (Outside Hitter)' },
  { id: 'Opposite Hitter', label: 'บีหลัง (Opposite Hitter)' },
  { id: 'Middle Blocker', label: 'บอลเร็ว / บล็อกกลาง (Middle Blocker)' },
  { id: 'Setter', label: 'ตัวเซต (Setter)' },
  { id: 'Libero', label: 'ตัวรับอิสระ / ลิเบโร่ (Libero)' },
  { id: 'Other', label: 'ตำแหน่งอื่น ๆ' },
];

export function getPositionLabel(posId) {
  return PLAYER_POSITIONS.find((p) => p.id === posId)?.label || posId || '-';
}

export const ROADMAP_PHASES = [
  { num: '01', name: 'Foundation & UI Design', status: 'active' },
  { num: '02', name: 'Authentication & RBAC', status: 'pending' },
  { num: '03', name: 'Tournament Management', status: 'pending' },
  { num: '04', name: 'Team & Player Management', status: 'pending' },
  { num: '05', name: 'Match Management', status: 'pending' },
  { num: '06', name: 'Score Engine', status: 'pending' },
  { num: '07', name: 'Real-time Infrastructure', status: 'pending' },
  { num: '08', name: 'OBS Local Bridge', status: 'pending' },
  { num: '09', name: 'Broadcast Graphics', status: 'pending' },
  { num: '10', name: 'Quick Broadcast', status: 'pending' },
  { num: '11', name: 'OBS Scene Management', status: 'pending' },
  { num: '12', name: 'Streaming Integration', status: 'pending' },
  { num: '13', name: 'Statistics & Reports', status: 'pending' },
  { num: '14', name: 'Public Website', status: 'pending' },
  { num: '15', name: 'Testing & Deployment', status: 'pending' },
];

export const STANDARD_SCENES = [
  { id: 'starting-soon', name: 'กำลังจะเริ่มถ่ายทอดสด', note: 'หน้าจอเริ่มต้นก่อนแข่ง' },
  { id: 'main-camera', name: 'กล้องหลักเต็มจอ', note: 'ภาพสนามแบบเต็มหน้าจอ' },
  { id: 'main-scoreboard', name: 'กล้องหลัก + สกอร์บอร์ด', note: 'ภาพสนามพร้อมป้ายคะแนน' },
  { id: 'team-intro', name: 'แนะนำทีมแข่งขัน', note: 'กราฟิกแนะนำทั้งสองทีม' },
  { id: 'player-intro', name: 'แนะนำนักกีฬา', note: 'โปรไฟล์นักกีฬาลงสนาม' },
  { id: 'timeout', name: 'เวลานอก', note: 'แสดงระหว่างขอเวลานอก' },
  { id: 'set-break', name: 'พักระหว่างเซต', note: 'สรุปคะแนนช่วงพักเซต' },
  { id: 'match-point', name: 'แต้มชี้ขาดแมตช์', note: 'เน้นบรรยากาศแต้มสำคัญ' },
  { id: 'winner', name: 'ประกาศทีมชนะ', note: 'สรุปผู้ชนะหลังจบเกม' },
  { id: 'ending', name: 'ปิดรายการถ่ายทอดสด', note: 'ขอบคุณผู้ชมก่อนจบไลฟ์' },
  { id: 'please-wait', name: 'กรุณารอสักครู่', note: 'หน้าจอพักรอชั่วคราว' },
  { id: 'tech-diff', name: 'สัญญาณขัดข้อง', note: 'แจ้งเตือนระหว่างแก้ไขสัญญาณ' },
];

export const ANNOUNCEMENT_PRESETS = [
  'การแข่งขันกำลังจะเริ่มในอีกไม่ช้า',
  'กรุณารอสักครู่',
  'ขณะนี้อยู่ระหว่างพักการแข่งขัน',
  'นักกีฬาทั้งสองทีมเตรียมความพร้อม',
  'พักระหว่างเซต',
  'ขออภัยในความไม่สะดวก',
  'กำลังดำเนินการแก้ไขสัญญาณถ่ายทอดสด',
  'การถ่ายทอดสดกลับมาดำเนินการแล้ว',
  'ขอเชิญผู้ชมติดตามการแข่งขันต่อ',
  'การแข่งขันสิ้นสุดลงแล้ว',
  'ขอขอบคุณผู้ชมทุกท่าน',
];

export const STUDENT_WORKFLOW_STEPS = [
  'ตรวจสอบ OBS Studio และ Local Bridge',
  'ตรวจสอบภาพกล้องและระดับเสียงไมค์',
  'เลือกรายการและการแข่งขันที่ต้องการถ่ายทอด',
  'ตรวจสอบชื่อทีม โลโก้ และสีทีม',
  'ตรวจสอบสถานะคะแนนเริ่มต้น (0 - 0)',
  'เปลี่ยน Scene ไปที่ Starting Soon',
  'ตรวจสอบปลายทางสตรีม (YouTube / Facebook / RTMP)',
  'กดเริ่มถ่ายทอดสด (Start Streaming)',
  'กดเริ่มการแข่งขันเมื่อพร้อม',
  'ควบคุมคะแนนและกราฟิกระหว่างแข่งขัน',
  'จบการแข่งขันและแสดงกราฟิกผู้ชนะ',
  'สรุปผลและตรวจสอบการปิดสตรีม',
];
