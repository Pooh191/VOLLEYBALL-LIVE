/**
 * Broadcast Session & Announcement Service
 * Keeps matchStatus and broadcastStatus STRICTLY separated.
 */

import { getFirebase } from '../core/firebase.js';
import { getCurrentAuth } from './auth-service.js';

export const GLOBAL_SESSION_ID = 'active';

export async function updateBroadcastState(sessionId, patch) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase');
  const user = getCurrentAuth().user;
  if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อนควบคุมการถ่ายทอดสด');

  const id = sessionId || GLOBAL_SESSION_ID;
  await sdk.db.setDoc(
    sdk.db.doc(db, 'broadcastSessions', id),
    {
      ...patch,
      updatedAt: sdk.db.serverTimestamp(),
      updatedBy: user.uid,
    },
    { merge: true }
  );
}

export async function sendAnnouncement(sessionId, { text, color = '#f59e0b', bg = '#0f172a', position = 'bottom', durationSec = 10 }) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase');
  const user = getCurrentAuth().user;
  if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อนส่งประกาศ');

  const id = sessionId || GLOBAL_SESSION_ID;
  const expiresAtMs = durationSec > 0 ? Date.now() + durationSec * 1000 : 0;

  await sdk.db.setDoc(
    sdk.db.doc(db, 'broadcastSessions', id),
    {
      announcement: {
        active: true,
        text,
        color,
        bg,
        position,
        durationSec,
        expiresAtMs,
        sentAtMs: Date.now(),
      },
      updatedAt: sdk.db.serverTimestamp(),
      updatedBy: user.uid,
    },
    { merge: true }
  );

  // Also persist to announcements log
  await sdk.db.addDoc(sdk.db.collection(db, 'announcements'), {
    sessionId: id,
    text,
    color,
    bg,
    position,
    durationSec,
    createdAt: sdk.db.serverTimestamp(),
    createdBy: user.uid,
  });
}

export async function clearAnnouncement(sessionId) {
  await updateBroadcastState(sessionId || GLOBAL_SESSION_ID, {
    announcement: {
      active: false,
      text: '',
      expiresAtMs: 0,
    },
  });
}
