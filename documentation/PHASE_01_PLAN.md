# PHASE 01: Architecture, Design System & Implementation Plan

> **Project:** VOLLEYBALL LIVE — Student Sports Broadcast & Tournament Management System  
> **Phase:** 01 / 15 — Foundation & UI Design  
> **Status:** In Progress (UI Foundation only — NO Phase 02+ backend/auth/OBS implementation yet)

---

## 1. Requirements Analysis (สรุปข้อกำหนดระบบ)

ระบบ **VOLLEYBALL LIVE** เป็นแพลตฟอร์มจัดการแข่งขันและถ่ายทอดสดกีฬาวอลเลย์บอลแบบครบวงจรสำหรับนักเรียน โดยมีองค์ประกอบหลัก 4 ส่วน:

| ส่วนระบบ | บทบาทหลัก | เทคโนโลยี | Phase เริ่มเชื่อมต่อจริง |
| :--- | :--- | :--- | :--- |
| **1. Cloud System** | Auth, RBAC (8 Roles), Firestore (14 Collections), Score Engine, Statistics, Audit Logs | Firebase Auth, Firestore, Storage, Hosting, Cloud Functions | Phase 02–07, 13 |
| **2. Local Broadcast System** | OBS Studio, WebSocket v5 (`127.0.0.1:4455`), Local Bridge, Browser Source Overlays (1920×1080) | Node.js Runtime, OBS WebSocket v5, HTML/CSS/JS Overlays | Phase 08–09, 11–12 |
| **3. Control Panel** | Admin Dashboard, Score Control, Quick Broadcast (Student Mode), Graphics/Scene/OBS/Streaming Monitor | HTML5, CSS3, Vanilla JS (ES Modules) | Phase 01 (UI), Phase 06–12 (Live) |
| **4. Public Website** | หน้าแรก, โปรแกรม, คะแนนสด, ถ่ายทอดสด, ตารางคะแนน, ผลการแข่งขัน, ทีม, นักกีฬา | HTML5, CSS3, Vanilla JS (Responsive) | Phase 01 (UI), Phase 14 (Live) |

### ข้อกำหนดสำคัญเชิงสถาปัตยกรรมที่ต้องวางรากฐานตั้งแต่ Phase 01
- **No Frontend Frameworks:** ใช้ HTML5 + CSS3 + Vanilla JS ES Modules ล้วน แยกไฟล์เป็นโมดูลชัดเจน
- **Dynamic Custom Branding:** ห้าม Hardcode สีประจำระบบ ต้องใช้ CSS Custom Properties ทั้งหมด
- **Separate Status Models:** แยก `Match Status` และ `Broadcast Status` ออกจากกันอย่างชัดเจนตั้งแต่ระดับ Component และ Design System
- **Strict Honesty & Reliability:** ไม่มี Fake Login, ไม่มี Mock Data ปะปนกับข้อมูล Production, แยก Environment Label (`DEV` / `PRACTICE` / `PROD`), ปุ่มสำคัญมี Confirmation Dialog และทุก UI State (`Loading / Skeleton / Empty / Error / Offline`) พร้อมใช้งานจริง
- **Security Boundaries:** ไม่เปิด OBS WebSocket สู่ Internet, ไม่เก็บ Stream Key / Password ใน Frontend

---

## 2. File Structure (โครงสร้างไฟล์ Phase 01)

```text
VOLLEYBALL-LIVE/
├── index.html                        # Portal Entry & Phase 01 System Hub
├── login.html                        # Auth UI (Email/Password + Reset UI, No Fake Auth)
├── admin/
│   ├── dashboard.html                # Admin Dashboard (Core Phase 01)
│   ├── tournaments.html              # Tournament Management Shell (Phase 03)
│   ├── matches.html                  # Match Management Shell (Phase 05)
│   ├── teams.html                    # Team Management Shell (Phase 04)
│   ├── players.html                  # Player Management Shell (Phase 04)
│   ├── users.html                    # Users & RBAC Shell (Phase 02)
│   ├── statistics.html               # Statistics Shell (Phase 13)
│   ├── reports.html                  # Reports & Export Shell (Phase 13)
│   └── settings.html                 # Live Custom Branding & Theme Studio (Phase 01)
├── control/
│   ├── index.html                    # Control Panel Hub (Core Phase 01)
│   ├── score.html                    # Match Control & Score Operator UI (Core Phase 01 / Engine Phase 06)
│   ├── quick-broadcast.html          # Student Quick Broadcast Panel (Core Phase 01 / Live Phase 10)
│   ├── graphics.html                 # Broadcast Graphics Shell (Phase 09)
│   ├── scenes.html                   # OBS Scene Management Shell (Phase 11)
│   ├── obs.html                      # OBS Monitor UI (Core Phase 01 / Bridge Phase 08)
│   └── streaming.html                # Streaming Destinations Shell (Phase 12)
├── public/
│   ├── index.html                    # Public Home (Core Phase 01)
│   ├── live.html                     # Live Center Shell (Phase 14)
│   ├── schedule.html                 # Schedule Shell (Phase 14)
│   ├── standings.html                # Standings Shell (Phase 14)
│   ├── results.html                  # Results Shell (Phase 14)
│   ├── teams.html                    # Public Teams Shell (Phase 14)
│   └── players.html                  # Public Players Shell (Phase 14)
├── overlay/                          # Reserved for Phase 09 (1920x1080 Browser Sources)
├── bridge/                           # Reserved for Phase 08 (Node.js OBS Local Bridge)
├── firebase/                         # Reserved for Phase 02+ (Rules, Indexes, Functions)
├── css/
│   ├── tokens.css                    # CSS Variables, Custom Branding, Dark/Light Themes
│   ├── global.css                    # Base, Typography, UI Components, States, A11y
│   ├── auth.css                      # Login & Password Reset layout
│   ├── dashboard.css                 # Admin shell, Sidebar, Topbar, KPI, Tables
│   ├── control.css                   # Control room, Score deck, Quick Broadcast, OBS Monitor
│   └── public.css                    # Public site header, Hero, Grids, Footer
├── js/
│   ├── core/
│   │   ├── config.js                 # Environment mode, Phase metadata, Default brand tokens
│   │   ├── navigation.js             # Route definitions & relative path resolver
│   │   └── theme.js                  # Dynamic CSS Variable Custom Branding manager
│   ├── components/
│   │   ├── icons.js                  # Inline SVG icon registry
│   │   ├── toast.js                  # Accessible Toast notification system
│   │   ├── modal.js                  # Accessible Modal & Confirmation Dialog
│   │   ├── status-pill.js            # Separate Match Status & Broadcast Status renderers
│   │   └── shell.js                  # Shared Sidebar, Topbar, Mobile Drawer, Public Nav, Student Mode
│   ├── modules/
│   │   ├── gateway-page.js           # Portal entry interactions
│   │   ├── login-page.js             # Form validation & Phase 02 gate dialog
│   │   ├── dashboard-page.js         # Admin dashboard UI state & skeleton preview toggle
│   │   ├── settings-page.js          # Live Custom Branding editor
│   │   ├── control-page.js           # Control panel tabs, checklist & preview controls
│   │   ├── quick-broadcast-page.js   # 10 Thai broadcast buttons & confirmation dialogs
│   │   ├── score-page.js             # Score control UI layout & safety confirmation hooks
│   │   ├── obs-page.js               # OBS monitor UI & security notice interactions
│   │   ├── public-page.js            # Public mobile nav, filter tabs & live status bar
│   │   └── shell-page.js             # Shared interactive handler for Phase 02–14 shell pages
│   └── utils/
│       └── dom.js                    # Safe DOM utilities & HTML escaping
├── assets/
│   ├── logos/volleyball-live-mark.svg
│   ├── images/
│   ├── fonts/
│   └── sounds/
├── documentation/
│   └── PHASE_01_PLAN.md
└── README.md
```

---

## 3. Design System (ระบบการออกแบบ)

### Aesthetic Direction
**Professional Sports Broadcast Control Room** — ความคมชัดสูง ใช้งานง่ายสำหรับนักเรียน ลดความล้าสายตาขณะควบคุมการถ่ายทอดสด รองรับทั้ง **Broadcast Slate (Dark Default)** และ **Studio Daylight (Light)** พร้อมระบบ **Custom Branding** ที่แก้ไขได้จริงแบบเรียลไทม์ผ่าน CSS Variables

### Core CSS Custom Properties (`css/tokens.css`)
- **Branding:** `--brand-primary`, `--brand-secondary`, `--brand-accent`, `--team-a-color`, `--team-b-color`
- **Surfaces:** `--bg-app`, `--bg-surface`, `--bg-elevated`, `--bg-subtle`, `--border-default`, `--border-strong`
- **Typography:** `--font-sans` (`IBM Plex Sans Thai`, system fallback), `--font-display` (`Chakra Petch`, system fallback), `--font-mono` (`JetBrains Mono`, monospace), `font-variant-numeric: tabular-nums`
- **Semantic Broadcast Status Colors:**
  - Live / Danger: `--status-live` (`#ef4444`)
  - Connected / Ready / Success: `--status-ready` (`#10b981`)
  - Warning / Set Break / Reconnecting: `--status-warning` (`#f59e0b`)
  - Info / Scheduled / Preparing: `--status-info` (`#38bdf8`)
  - Offline / Neutral: `--status-offline` (`#64748b`)
- **Spacing, Radius, Elevation & Z-Index Scale:** สม่ำเสมอตาม 4px grid (`--space-1` ถึง `--space-16`)
- **Accessibility:** Skip-to-content link, visible `:focus-visible` outline, `prefers-reduced-motion` support, minimum 44×44px touch targets on Student/Control buttons, `aria-live` toast region, keyboard-accessible modal (`Escape` + focus return).

---

## 4. Phase 01 Development Plan (แผนการพัฒนา)

1. **Tokens & Global Styles** (`css/tokens.css`, `css/global.css`, section CSS files)
2. **Core JS & Reusable UI Components** (`config.js`, `navigation.js`, `theme.js`, `icons.js`, `toast.js`, `modal.js`, `status-pill.js`, `shell.js`, `dom.js`)
3. **Gateway & Authentication UI** (`index.html`, `login.html`)
4. **Admin Suite** (`admin/dashboard.html`, `admin/settings.html`, and linked navigation shell pages)
5. **Broadcast Control Suite** (`control/index.html`, `control/quick-broadcast.html`, `control/score.html`, `control/obs.html`, and linked shell pages)
6. **Public Website Suite** (`public/index.html`, and linked public navigation shell pages)
7. **Verification** — ทดสอบไฟล์ HTML/JS/CSS, ตรวจสอบลิงก์ทั้งหมด (zero broken links), ตรวจสอบ ES Module syntax, ทดสอบผ่าน Local HTTP Server ในการเข้าถึงจริง และสรุปรายงานก่อนรออนุมัติ Phase 02
