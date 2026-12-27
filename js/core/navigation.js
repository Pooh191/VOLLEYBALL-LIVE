/**
 * Shared Navigation Registry for Admin, Control, and Public sections
 */

export const ADMIN_NAV_GROUPS = [
  {
    label: 'จัดการแข่งขัน',
    items: [
      { id: 'admin-dashboard', label: 'ภาพรวมระบบ', path: 'admin/dashboard.html', icon: 'dashboard' },
      { id: 'admin-tournaments', label: 'รายการแข่งขัน', path: 'admin/tournaments.html', icon: 'trophy' },
      { id: 'admin-matches', label: 'จัดการคู่แข่งขัน', path: 'admin/matches.html', icon: 'calendar' },
      { id: 'admin-teams', label: 'จัดการทีม', path: 'admin/teams.html', icon: 'shield' },
      { id: 'admin-players', label: 'รายชื่อนักกีฬา', path: 'admin/players.html', icon: 'users' },
    ],
  },
  {
    label: 'สถิติและตั้งค่าระบบ',
    items: [
      { id: 'admin-statistics', label: 'สถิติการแข่งขัน', path: 'admin/statistics.html', icon: 'chart' },
      { id: 'admin-reports', label: 'รายงาน / ส่งออก CSV', path: 'admin/reports.html', icon: 'file' },
      { id: 'admin-users', label: 'ผู้ใช้และตำแหน่ง', path: 'admin/users.html', icon: 'lock' },
      { id: 'admin-settings', label: 'สีและตั้งค่าเว็บ', path: 'admin/settings.html', icon: 'palette' },
    ],
  },
  {
    label: 'สลับหน้าด่วน',
    items: [
      { id: 'go-control', label: 'ไปหน้าควบคุมถ่ายทอดสด', path: 'control/index.html', icon: 'radio' },
      { id: 'go-public', label: 'เว็บไซต์สำหรับผู้ชม', path: 'public/index.html', icon: 'globe' },
      { id: 'go-gateway', label: 'หน้าแรกระบบ', path: 'index.html', icon: 'home' },
    ],
  },
];

export const CONTROL_NAV_GROUPS = [
  {
    label: 'ควบคุมการถ่ายทอดสด',
    items: [
      { id: 'control-index', label: 'ศูนย์ควบคุมหลัก', path: 'control/index.html', icon: 'sliders' },
      { id: 'control-quick', label: 'ปุ่มควบคุมด่วน', path: 'control/quick-broadcast.html', icon: 'bolt' },
      { id: 'control-score', label: 'ควบคุมคะแนนสด', path: 'control/score.html', icon: 'scoreboard' },
      { id: 'control-graphics', label: 'กราฟิก / ลิงก์ OBS', path: 'control/graphics.html', icon: 'layers' },
      { id: 'control-scenes', label: 'จัดการฉาก (Scene)', path: 'control/scenes.html', icon: 'layout' },
    ],
  },
  {
    label: 'อุปกรณ์และช่องทางสตรีม',
    items: [
      { id: 'control-obs', label: 'สถานะ OBS', path: 'control/obs.html', icon: 'monitor' },
      { id: 'control-streaming', label: 'ปลายทางถ่ายทอดสด', path: 'control/streaming.html', icon: 'broadcast' },
    ],
  },
  {
    label: 'สลับหน้าด่วน',
    items: [
      { id: 'go-admin', label: 'ไปหน้าผู้ดูแลระบบ', path: 'admin/dashboard.html', icon: 'dashboard' },
      { id: 'go-public', label: 'เว็บไซต์สำหรับผู้ชม', path: 'public/index.html', icon: 'globe' },
      { id: 'go-gateway', label: 'หน้าแรกระบบ', path: 'index.html', icon: 'home' },
    ],
  },
];

export const PUBLIC_NAV_ITEMS = [
  { id: 'public-home', label: 'หน้าแรก', path: 'public/index.html' },
  { id: 'public-live', label: 'ถ่ายทอดสด', path: 'public/live.html' },
  { id: 'public-schedule', label: 'โปรแกรมแข่งขัน', path: 'public/schedule.html' },
  { id: 'public-standings', label: 'ตารางคะแนน', path: 'public/standings.html' },
  { id: 'public-results', label: 'ผลการแข่งขัน', path: 'public/results.html' },
  { id: 'public-teams', label: 'ทีม', path: 'public/teams.html' },
  { id: 'public-players', label: 'นักกีฬา', path: 'public/players.html' },
];
