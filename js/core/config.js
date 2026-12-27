/**
 * VOLLEYBALL LIVE — Core System Configuration (Phase 01 Foundation)
 * No secrets, API keys, passwords, or stream keys may ever be stored here.
 */

export const APP_CONFIG = {
  appName: 'VOLLEYBALL LIVE',
  appSubtitle: 'Student Sports Broadcast & Tournament System',
  currentPhase: 1,
  environment: 'PROD',
  version: '1.2.0',
  publicBaseUrl: 'https://volleyball-live-d8ffd.web.app',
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

const PUBLIC_URL_STORAGE_KEY = 'vl_public_base_url_v1';

export function isLocalOrPrivateHost(hostname = '') {
  return (
    !hostname ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    /^10\.\d+\.\d+\.\d+$/.test(hostname) ||
    /^192\.168\.\d+\.\d+$/.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(hostname)
  );
}

/**
 * Always returns a proper registered/hosted domain URL for OBS overlays & public links
 * (never emits raw 192.168.x.x or 127.0.0.1 unless explicitly saved by user).
 */
export function getPublicBaseUrl(cloudOverride = '') {
  const clean = (u) => String(u || '').trim().replace(/\/+$/, '');
  if (cloudOverride && /^https?:\/\//i.test(cloudOverride)) return clean(cloudOverride);
  try {
    const saved = localStorage.getItem(PUBLIC_URL_STORAGE_KEY);
    if (saved && /^https?:\/\//i.test(saved)) return clean(saved);
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && !isLocalOrPrivateHost(window.location.hostname)) {
    const baseDir = window.location.pathname.replace(/\/(admin|control|public|overlay)\/.*$/, '');
    return clean(`${window.location.origin}${baseDir}`);
  }
  return clean(APP_CONFIG.publicBaseUrl);
}

export function savePublicBaseUrl(url) {
  const cleaned = String(url || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(cleaned)) {
    throw new Error('กรุณากรอก URL ให้ขึ้นต้นด้วย https:// หรือ http://');
  }
  try {
    localStorage.setItem(PUBLIC_URL_STORAGE_KEY, cleaned);
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

export const OVERLAY_PRESETS = [
  { key: 'scoreboard', sourceName: 'VL - สกอร์บอร์ดหลัก', file: 'overlay/scoreboard.html', title: 'สกอร์บอร์ดหลัก (Main Scoreboard)', desc: 'ป้ายคะแนนสด + แถบประกาศ + ป้าย Set/Match Point (พื้นหลังใส)' },
  { key: 'announcement', sourceName: 'VL - แถบประกาศ', file: 'overlay/announcement.html', title: 'แถบประกาศ (Announcement)', desc: 'แสดงข้อความประกาศจากหน้าปุ่มควบคุมด่วน (พื้นหลังใส)' },
  { key: 'starting-soon', sourceName: 'VL - กำลังจะเริ่มแข่งขัน', file: 'overlay/starting-soon.html', title: 'กำลังจะเริ่มแข่งขัน (Starting Soon)', desc: 'หน้าจอก่อนเริ่มการแข่งขันพร้อมชื่อคู่แข่งขัน' },
  { key: 'lineup', sourceName: 'VL - รายชื่อนักกีฬา', file: 'overlay/lineup.html', title: 'รายชื่อนักกีฬา (Team Lineup)', desc: 'แสดงรายชื่อนักกีฬาทั้งสองทีมจากฐานข้อมูลจริง' },
  { key: 'player-profile', sourceName: 'VL - โปรไฟล์นักกีฬา', file: 'overlay/player-profile.html', title: 'โปรไฟล์นักกีฬา (Player Profile)', desc: 'ป้ายแนะนำนักกีฬา รูป เบอร์ ตำแหน่ง ส่วนสูง (พื้นหลังใส)' },
  { key: 'timeout', sourceName: 'VL - เวลานอก', file: 'overlay/timeout.html', title: 'เวลานอก (Timeout 30 วินาที)', desc: 'ป้ายเวลานอกพร้อมเวลานับถอยหลังอัตโนมัติ (พื้นหลังใส)' },
  { key: 'substitution', sourceName: 'VL - เปลี่ยนตัวนักกีฬา', file: 'overlay/substitution.html', title: 'เปลี่ยนตัวนักกีฬา (Substitution)', desc: 'กราฟิกนักกีฬาออก → เข้า (พื้นหลังใส)' },
  { key: 'set-result', sourceName: 'VL - สรุปคะแนนเซต', file: 'overlay/set-result.html', title: 'สรุปคะแนนแต่ละเซต (Set Result)', desc: 'หน้าจอพักระหว่างเซตแสดงคะแนนเซตที่จบแล้ว' },
  { key: 'winner', sourceName: 'VL - ประกาศทีมชนะ', file: 'overlay/winner.html', title: 'ประกาศทีมชนะ (Match Winner)', desc: 'สรุปผู้ชนะและผลคะแนนทุกเซต' },
  { key: 'ending', sourceName: 'VL - ปิดรายการ', file: 'overlay/ending.html', title: 'ปิดรายการ (Ending)', desc: 'หน้าจอขอบคุณผู้ชมก่อนจบการถ่ายทอดสด' },
];

export const SCENE_OVERLAY_MAP = {
  'กำลังจะเริ่มถ่ายทอดสด': ['starting-soon', 'announcement'],
  'กล้องหลักเต็มจอ': ['announcement'],
  'กล้องหลัก + สกอร์บอร์ด': ['scoreboard', 'timeout', 'player-profile', 'substitution', 'announcement'],
  'แนะนำทีมแข่งขัน': ['lineup', 'announcement'],
  'แนะนำนักกีฬา': ['player-profile', 'announcement'],
  'เวลานอก': ['scoreboard', 'timeout'],
  'พักระหว่างเซต': ['set-result', 'announcement'],
  'แต้มชี้ขาดแมตช์': ['scoreboard', 'announcement'],
  'ประกาศทีมชนะ': ['winner'],
  'ปิดรายการถ่ายทอดสด': ['ending'],
  'กรุณารอสักครู่': ['starting-soon', 'announcement'],
  'สัญญาณขัดข้อง': ['announcement'],
};

export function buildSetupLayouts(baseUrl, matchId = '') {
  const cleanBase = String(baseUrl || APP_CONFIG.publicBaseUrl).trim().replace(/\/+$/, '');
  const query = matchId ? `?matchId=${encodeURIComponent(matchId)}` : '';
  const presetMap = Object.fromEntries(OVERLAY_PRESETS.map((o) => [o.key, o]));

  return STANDARD_SCENES.map((scene) => {
    const keys = SCENE_OVERLAY_MAP[scene.name] || [];
    return {
      sceneName: scene.name,
      sources: keys
        .map((k) => presetMap[k])
        .filter(Boolean)
        .map((preset) => ({
          name: preset.sourceName,
          kind: 'browser_source',
          url: `${cleanBase}/${preset.file}${query}`,
          width: 1920,
          height: 1080,
          enabled: true,
        })),
    };
  });
}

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
