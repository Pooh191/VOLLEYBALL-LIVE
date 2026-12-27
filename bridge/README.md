# OBS Local Bridge (Node.js • ไม่ต้อง `npm install`)

โปรแกรมนี้เชื่อมหน้าเว็บ **VOLLEYBALL LIVE** เข้ากับ **OBS Studio (WebSocket v5)** ภายในเครื่องเดียวกันอย่างปลอดภัย

## วิธีใช้งาน (3 ขั้นตอน)

1. **เปิด WebSocket ใน OBS Studio:**
   - เปิด OBS → เมนู **Tools → WebSocket Server Settings**
   - ติ๊ก **Enable WebSocket Server** (Port: `4455`)
   - ติ๊ก **Enable Authentication** และตั้งรหัสผ่าน → กด **OK**

2. **เปิด Local Bridge:**
   - ดับเบิลคลิกไฟล์ **`start-bridge.bat`** (หรือรัน `node bridge/src/server.js`)
   - คัดลอกค่า **Bridge Token** ที่แสดงในหน้าต่างดำ

3. **เชื่อมต่อจากหน้าเว็บ:**
   - เปิดเมนู **สถานะ OBS** (`control/obs.html`)
   - วาง **Bridge Token** + รหัสผ่าน OBS WebSocket → กด **เชื่อมต่อ OBS**

> **ความปลอดภัย:** Bridge เปิดเฉพาะ `127.0.0.1:4456` และเก็บ Token/รหัสผ่านไว้เฉพาะบนเครื่องนี้เท่านั้น (ห้ามนำไฟล์ `.bridge-token` หรือ `config.local.json` ไปแชร์หรือขึ้น GitHub)
