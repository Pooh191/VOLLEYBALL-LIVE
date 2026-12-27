# คู่มือการเชื่อมต่อ Firebase สำหรับ VOLLEYBALL LIVE (ทีละขั้นตอน)

ทำตามขั้นตอนนี้เพียงครั้งเดียว ระบบทั้ง **Login, จัดการรายการแข่งขัน, ทีม, นักกีฬา, บันทึกคะแนนสด, Quick Broadcast, OBS Overlay (1920×1080), สถิติ, รายงาน CSV และเว็บไซต์สาธารณะ** จะทำงานจริงแบบ Real-time ทันที

---

## ขั้นตอนที่ 1: สร้าง Firebase Project

1. เปิดเว็บ [Firebase Console](https://console.firebase.google.com/) และเข้าสู่ระบบด้วยบัญชี Google
2. กด **Add project** (เพิ่มโปรเจกต์)
3. ตั้งชื่อ เช่น `volleyball-live-school` → กด **Continue**
4. จะเปิดหรือปิด Google Analytics ก็ได้ → กด **Create project** และรอจนเสร็จ

---

## ขั้นตอนที่ 2: เพิ่ม Web App และคัดลอก `firebaseConfig`

1. ในหน้าหลักของโปรเจกต์ กดไอคอน **`</>` (Web)**
2. ตั้งชื่อ App เช่น `volleyball-live-web` → กด **Register app**
3. หน้าจอจะแสดงโค้ด `const firebaseConfig = { ... }` เช่น:

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "volleyball-live-school.firebaseapp.com",
  projectId: "volleyball-live-school",
  storageBucket: "volleyball-live-school.firebasestorage.app",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef123456"
};
```

4. เปิดไฟล์ **`js/core/firebase-config.js`** ในโปรเจกต์นี้
5. นำค่าทั้ง 6 บรรทัดไปวางแทนข้อความ `REPLACE_WITH_...` แล้วกดบันทึก (Save)

> **สำคัญ:** ห้ามนำ OBS Password, Stream Key ของ YouTube/Facebook หรือ Service Account JSON Private Key มาวางใน `firebase-config.js`

---

## ขั้นตอนที่ 3: เปิดใช้งาน Authentication (Email/Password)

1. ในเมนูซ้ายของ Firebase Console เลือก **Build → Authentication**
2. กด **Get started**
3. เลือกแท็บ **Sign-in method** → กด **Email/Password**
4. เปิดสวิตช์ **Enable** → กด **Save**

---

## ขั้นตอนที่ 4: สร้างฐานข้อมูล Cloud Firestore

1. เมนูซ้ายเลือก **Build → Firestore Database**
2. กด **Create database**
3. เลือก Location ใกล้ประเทศไทย เช่น **`asia-southeast1` (Singapore)**
4. เลือกโหมด **Start in production mode** → กด **Create**
5. เมื่อสร้างเสร็จ ให้ไปที่แท็บ **Rules** ของ Firestore Database
6. คัดลอกเนื้อหาทั้งหมดจากไฟล์ **[firebase/firestore.rules](../firebase/firestore.rules)** มาวางทับในกล่อง Rules → กด **Publish**

> กฎนี้จะป้องกันไม่ให้คนทั่วไปแก้ไขคะแนนหรือข้อมูล และบังคับว่า `scoreEvents` ลบหรือแก้ไขไม่ได้ (Append-Only)

---

## ขั้นตอนที่ 5: เปิดใช้งาน Firebase Storage (สำหรับอัปโหลดโลโก้และรูปนักกีฬา)

1. เมนูซ้ายเลือก **Build → Storage**
2. กด **Get started** → เลือกโหมด Production → เลือก Location เดียวกับ Firestore → กด **Done**
3. ไปที่แท็บ **Rules** ของ Storage
4. คัดลอกเนื้อหาทั้งหมดจากไฟล์ **[firebase/storage.rules](../firebase/storage.rules)** มาวางทับ → กด **Publish**

---

## ขั้นตอนที่ 6: สร้าง Composite Indexes (สำหรับประวัติคะแนนเร็วขึ้น)

เมื่อใช้งานหน้า Score Control หรือรายงานครั้งแรก หาก Console แจ้งให้สร้าง Index สามารถคลิกลิงก์ที่ Firebase แสดงได้เลย หรือ Deploy ผ่าน Firebase CLI ด้วยไฟล์ `firebase/firestore.indexes.json` ที่เตรียมไว้ให้แล้ว:

```powershell
# ติดตั้ง Firebase CLI (ครั้งเดียว)
npm install -g firebase-tools

# ล็อกอินและ Deploy Rules + Indexes (รันในโฟลเดอร์ firebase/)
cd d:\livevolleyball\firebase
firebase login
firebase use --add
firebase deploy --only firestore,storage
```

---

## ขั้นตอนที่ 7: เปิดใช้งานเว็บ และตั้งบัญชีแรกเป็น `super_admin`

1. รัน HTTP Server ในโฟลเดอร์ `d:\livevolleyball` (เพราะใช้ ES Modules ห้ามเปิดไฟล์ `.html` ด้วย `file://` โดยตรง):

```powershell
cd d:\livevolleyball
python -m http.server 8080
```

2. เปิดเบราว์เซอร์ไปที่ `http://localhost:8080/login.html`
3. เลือกแท็บ **สมัครบัญชีใหม่** → กรอกชื่อ อีเมล รหัสผ่าน → กด **สร้างบัญชีผู้ใช้**
   - เพื่อความปลอดภัย บัญชีใหม่ทุกบัญชีจะเริ่มต้นด้วยสิทธิ์ **`viewer`**
4. กลับไปที่ **Firebase Console → Firestore Database → Collection `users`**
5. คลิก Document ของบัญชีคุณ → แก้ไขฟิลด์ **`role`** จาก `viewer` เป็น **`super_admin`** → กด **Update**
6. รีเฟรชหน้าเว็บ คุณจะใช้งานสิทธิ์ผู้ดูแลสูงสุดได้ครบทุกเมนู (จัดการ Tournament, ทีม, นักกีฬา, แมตช์, Score Control, Quick Broadcast, เปลี่ยน Role ให้เพื่อนนักเรียนในหน้า `admin/users.html`)

---

## ขั้นตอนที่ 8: วิธีเพิ่ม Overlay เข้า OBS Studio

1. ไปที่เมนู **Control Panel → ควบคุมกราฟิก / Overlay** (`control/graphics.html`)
2. คัดลอก URL ของ Overlay ที่ต้องการ เช่น:
   - `http://localhost:8080/overlay/scoreboard.html`
   - `http://localhost:8080/overlay/announcement.html`
   - `http://localhost:8080/overlay/starting-soon.html`
   - `http://localhost:8080/overlay/winner.html`
   - `http://localhost:8080/overlay/ending.html`
3. ใน OBS Studio กด **`+` ใน Sources → เลือก Browser**
4. วาง URL → กำหนด **Width: `1920`**, **Height: `1080`** → กด **OK**
5. คะแนนและข้อความประกาศจะอัปเดตสดอัตโนมัติทันทีที่กดในหน้า Score Control หรือ Quick Broadcast!

---

## ขั้นตอนที่ 9: Deploy ขึ้นออนไลน์ด้วย Firebase Hosting (ใช้ข้ามเครื่องได้)

```powershell
cd d:\livevolleyball\firebase
firebase deploy --only hosting
```

หลัง Deploy เสร็จ จะได้ลิงก์ `https://<project-id>.web.app` ให้นักเรียนและผู้ชมเปิดจากมือถือ/แท็บเล็ต/OBS ได้ทันที (อย่าลืมตรวจใน **Authentication → Settings → Authorized domains** ว่ามีโดเมนของเว็บอยู่แล้ว)

---

## การแก้ไขปัญหาที่พบบ่อย

| อาการ | วิธีแก้ |
| :--- | :--- |
| แจ้ง `Missing or insufficient permissions` | ตรวจสอบว่าล็อกอินแล้ว และบัญชีมี `role` ที่ถูกต้องใน Firestore `users/{uid}` (เช่น `super_admin`, `admin`, `scorekeeper`, `producer`) |
| หน้าเว็บขึ้นว่า `ยังไม่ได้เชื่อมต่อ Firebase Project` | ตรวจว่าแก้ข้อความ `REPLACE_WITH_...` ใน `js/core/firebase-config.js` ครบทุกช่องและกด Refresh (Ctrl+F5) |
| เปิด `.html` แล้วปุ่มไม่ทำงาน | ต้องเปิดผ่าน `http://localhost:8080` หรือ Firebase Hosting (ห้ามดับเบิลคลิกเปิดแบบ `file:///`) |
| ประวัติคะแนน (`scoreEvents`) ไม่โหลด | กด F12 เปิด Console ถ้ามีลิงก์สร้าง Firestore Index ให้คลิกลิงก์นั้นแล้วกด Create Index (รอประมาณ 1–2 นาที) |
| อัปโหลดรูปไม่ได้ | ตรวจว่าเปิด Storage และ Publish `firebase/storage.rules` แล้ว และไฟล์เป็นรูปภาพขนาดไม่เกิน 5 MB |
