# VOLLEYBALL LIVE
**Student Sports Broadcast & Tournament Management System**  
ระบบบริหารจัดการแข่งขันและถ่ายทอดสดกีฬาวอลเลย์บอลแบบครบวงจรสำหรับนักเรียน

> **Current Stage:** `PHASE 01 — Foundation & UI Design`  
> ยังไม่เชื่อมต่อ Firebase Backend, Score Engine จริง หรือ OBS Local Bridge (รอคำสั่งอนุมัติ Phase 02 เป็นต้นไป)

## Technology Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES Modules) — ไม่ใช้ Frontend Framework
- **Backend (Phase 02+):** Firebase Authentication, Cloud Firestore, Firebase Storage, Hosting, Cloud Functions
- **Broadcast (Phase 08–12):** OBS Studio, OBS WebSocket v5 (`127.0.0.1:4455`), Node.js Local Bridge, 1920×1080 Browser Source Overlays

## Folder Structure
- `index.html` — หน้า Portal Entry รวมทางเข้าทุกส่วนของระบบ
- `login.html` — หน้าเข้าสู่ระบบ (UI Foundation — รอเชื่อม Firebase Auth ใน Phase 02)
- `admin/` — Admin Dashboard, Custom Branding Settings และหน้าเมนูผู้ดูแลทั้งหมด
- `control/` — Control Panel, Quick Broadcast (Student Mode), Match Control & Score UI, OBS Monitor และหน้าเมนูควบคุม
- `public/` — เว็บไซต์สาธารณะสำหรับผู้ชม
- `overlay/` — สำรองไว้สำหรับ Browser Source Overlays (Phase 09)
- `bridge/` — สำรองไว้สำหรับ OBS Local Bridge Node.js (Phase 08)
- `firebase/` — สำรองไว้สำหรับ Security Rules, Indexes และ Cloud Functions (Phase 02+)
- `css/` — Design System Tokens, Global Components และ Layout Styles
- `js/` — Modular ES Modules แยก `core/`, `components/`, `modules/`, `utils/`
- `documentation/` — เอกสารวิเคราะห์และแผนการพัฒนาแต่ละ Phase

## Running Locally (Preview Phase 01)
เนื่องจากใช้ JavaScript ES Modules กรุณาเปิดผ่าน HTTP Server ในเครื่อง (ไม่ควรเปิดด้วย `file://` โดยตรง):

```powershell
# ตัวอย่างด้วย Python
python -m http.server 8080

# หรือด้วย Node.js (npx)
npx --yes serve -l 8080 .
```

จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:8080/`

## Roadmap (15 Phases)
- [x] **Phase 01:** Foundation & UI Design *(รอผู้พัฒนาตรวจสอบและอนุมัติ)*
- [ ] **Phase 02:** Authentication & RBAC
- [ ] **Phase 03:** Tournament Management
- [ ] **Phase 04:** Team & Player Management
- [ ] **Phase 05:** Match Management
- [ ] **Phase 06:** Score Engine
- [ ] **Phase 07:** Real-time Infrastructure
- [ ] **Phase 08:** OBS Local Bridge
- [ ] **Phase 09:** Broadcast Graphics
- [ ] **Phase 10:** Quick Broadcast
- [ ] **Phase 11:** OBS Scene Management
- [ ] **Phase 12:** Streaming Integration
- [ ] **Phase 13:** Statistics & Reports
- [ ] **Phase 14:** Public Website
- [ ] **Phase 15:** Testing & Deployment
