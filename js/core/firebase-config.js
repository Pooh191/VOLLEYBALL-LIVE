/**
 * Firebase Web App Configuration
 * -------------------------------------------------------------------------
 * วิธีตั้งค่า:
 * 1. ไปที่ https://console.firebase.google.com/ > Project Settings > Your apps (Web)
 * 2. คัดลอกค่า firebaseConfig มาวางแทนข้อความ REPLACE_WITH_... ด้านล่าง
 * 3. ห้ามนำ OBS Password, Stream Key หรือ Service Account Private Key มาใส่ในไฟล์นี้
 *    (ค่า firebaseConfig เป็นตัวระบุโปรเจกต์ฝั่ง Client ที่ป้องกันสิทธิ์ด้วย Security Rules)
 */

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA6uJfGRHSOXCZrVoRjTNFwRlEinKQONgo",
  authDomain: "volleyball-live-d8ffd.firebaseapp.com",
  projectId: "volleyball-live-d8ffd",
  storageBucket: "volleyball-live-d8ffd.firebasestorage.app",
  messagingSenderId: "189688309952",
  appId: "1:189688309952:web:2e7b06465790040ab02525",
  measurementId: "G-HZTSZC2PHN"
};

export function isFirebaseConfigured() {
  return (
    Boolean(FIREBASE_CONFIG.apiKey) &&
    Boolean(FIREBASE_CONFIG.projectId) &&
    !String(FIREBASE_CONFIG.apiKey).startsWith('REPLACE_WITH_') &&
    !String(FIREBASE_CONFIG.projectId).startsWith('REPLACE_WITH_')
  );
}
