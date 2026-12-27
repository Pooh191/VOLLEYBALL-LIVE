/**
 * Shows a concise setup banner if Firebase config has not been pasted yet.
 */

import { isFirebaseConfigured } from '../core/firebase-config.js';
import { resolvePath } from './dom.js';

export function renderFirebaseNotice(container) {
  if (!container || isFirebaseConfigured()) return;
  const el = document.createElement('div');
  el.className = 'alert alert--warning';
  el.style.marginBottom = '16px';
  el.innerHTML = `
    <div class="alert__content">
      <strong>ยังไม่ได้เชื่อมต่อ Firebase Project</strong>
      คัดลอก <code>firebaseConfig</code> จาก Firebase Console มาวางในไฟล์
      <code>js/core/firebase-config.js</code> เพื่อเปิดใช้งานบันทึกข้อมูลจริงและล็อกอินทันที
      — <a class="auth-link" href="${resolvePath('documentation/FIREBASE_SETUP_TH.md')}" target="_blank" rel="noopener">อ่านคู่มือเชื่อมต่อทีละขั้นตอน</a>
    </div>
  `;
  container.prepend(el);
}
