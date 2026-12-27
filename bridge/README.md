# OBS Local Bridge (v1.2 • ควบคุมสร้างฉาก + Sources อัตโนมัติจากเว็บ)

โปรแกรมนี้เชื่อมหน้าเว็บ **VOLLEYBALL LIVE** เข้ากับ **OBS Studio (WebSocket v5)** ภายในเครื่องเดียวอย่างปลอดภัย ไม่ต้อง `npm install`

## วิธีใช้งาน (2 ขั้นตอน)

1. **เปิด WebSocket ใน OBS Studio** *(ทำครั้งเดียว)*:
   - เปิด OBS → เมนู **Tools → WebSocket Server Settings**
   - ติ๊ก **Enable WebSocket Server** (Port: `4455`) → กด **OK**

2. **ดับเบิลคลิกไฟล์ `start-volleyball-live.bat`** *(อยู่หน้าสุดของโฟลเดอร์โปรเจกต์)*:
   - เบราว์เซอร์จะเปิดหน้า **เชื่อมต่อ OBS** พร้อมจับคู่ Token ให้อัตโนมัติ
   - กดปุ่ม **"สร้างฉาก 12 ฉาก + Overlay ครบชุดใน OBS"** เพียงคลิกเดียว ระบบจะสร้างฉากและ Browser Source (1920×1080 พื้นหลังใส) ทั้งหมดให้อัตโนมัติโดยไม่ต้องเพิ่มเองทีละอัน!

## ลิงก์ Overlay แบบโดเมนจริง (ไม่ใช้ `192.168.x.x`)

- ค่าเริ่มต้น: `https://volleyball-live-d8ffd.web.app`
- ถ้าจดโดเมนเองแล้ว (เช่น `https://live.myschool.ac.th`) สามารถเปลี่ยนได้ทันทีในหน้า **สีและตั้งค่าเว็บ**, **เชื่อมต่อ OBS**, หรือ **กราฟิกและลิงก์ OBS**
- **Deploy ขึ้นโดเมนออนไลน์ (`web.app`):**
  ```powershell
  cd d:\livevolleyball\firebase
  firebase login
  firebase deploy --only hosting
  ```

> **หมายเหตุความปลอดภัย:** OBS WebSocket (`127.0.0.1:4455`) และ Bridge (`127.0.0.1:4456`) ทำงานเฉพาะภายในเครื่องนี้เท่านั้น และต้องใช้ Bridge Token ทุกคำสั่ง
