/**
 * Authentication & RBAC Service (Firebase Auth + Firestore users/{uid})
 */

import { getFirebase, isFirebaseConfigured } from '../core/firebase.js';

let currentUser = null;
let currentProfile = null;
const listeners = new Set();
let authSubscribed = false;

function notify() {
  for (const fn of listeners) {
    try {
      fn({ user: currentUser, profile: currentProfile });
    } catch (err) {
      console.error('Auth listener error:', err);
    }
  }
}

export function getCurrentAuth() {
  return { user: currentUser, profile: currentProfile };
}

export function hasRole(allowedRoles = []) {
  if (!currentUser || !currentProfile) return false;
  if (!allowedRoles.length) return true;
  return allowedRoles.includes(currentProfile.role);
}

export async function subscribeAuth(callback) {
  listeners.add(callback);

  if (!isFirebaseConfigured()) {
    callback({ user: null, profile: null, unconfigured: true });
    return () => listeners.delete(callback);
  }

  try {
    const { auth, db, sdk } = await getFirebase();
    if (!authSubscribed) {
      authSubscribed = true;
      sdk.auth.onAuthStateChanged(auth, async (user) => {
        currentUser = user;
        if (user) {
          const userRef = sdk.db.doc(db, 'users', user.uid);
          try {
            const snap = await sdk.db.getDoc(userRef);
            if (snap.exists()) {
              currentProfile = { id: snap.id, ...snap.data() };
            } else {
              // Auto-create missing user profile doc with safe default 'viewer' role
              const baseProfile = {
                email: user.email || '',
                displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
                role: 'viewer',
                status: 'active',
                createdAt: sdk.db.serverTimestamp(),
                updatedAt: sdk.db.serverTimestamp(),
              };
              await sdk.db.setDoc(userRef, baseProfile);
              currentProfile = { id: user.uid, ...baseProfile };
            }
          } catch (err) {
            console.error('Failed loading/creating user profile:', err);
            currentProfile = {
              id: user.uid,
              email: user.email,
              displayName: user.displayName || user.email,
              role: 'viewer',
              loadError: err?.message || String(err),
            };
          }
        } else {
          currentProfile = null;
        }
        notify();
      });
    } else if (currentUser !== null || currentProfile !== null) {
      callback({ user: currentUser, profile: currentProfile });
    }
  } catch (err) {
    console.error('Firebase init error:', err);
    callback({ user: null, profile: null, error: err?.message || String(err) });
  }

  return () => listeners.delete(callback);
}

export async function signInWithEmail(email, password) {
  const { auth, sdk } = await getFirebase();
  if (!auth) throw new Error('ยังไม่ได้ตั้งค่า Firebase กรุณาแก้ไขไฟล์ js/core/firebase-config.js');
  const cred = await sdk.auth.signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function registerAccount({ email, password, displayName }) {
  const { auth, db, sdk } = await getFirebase();
  if (!auth) throw new Error('ยังไม่ได้ตั้งค่า Firebase กรุณาแก้ไขไฟล์ js/core/firebase-config.js');

  const cred = await sdk.auth.createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName) {
    await sdk.auth.updateProfile(cred.user, { displayName: displayName.trim() });
  }

  // Always create new users as 'viewer' — enforced by Firestore Rules to prevent privilege escalation
  await sdk.db.setDoc(sdk.db.doc(db, 'users', cred.user.uid), {
    email: email.trim(),
    displayName: (displayName || email.split('@')[0]).trim(),
    role: 'viewer',
    status: 'active',
    createdAt: sdk.db.serverTimestamp(),
    updatedAt: sdk.db.serverTimestamp(),
  });

  return cred.user;
}

export async function sendResetPassword(email) {
  const { auth, sdk } = await getFirebase();
  if (!auth) throw new Error('ยังไม่ได้ตั้งค่า Firebase กรุณาแก้ไขไฟล์ js/core/firebase-config.js');
  await sdk.auth.sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser() {
  const { auth, sdk } = await getFirebase();
  if (!auth) return;
  await sdk.auth.signOut(auth);
}

export function mapAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
    case 'auth/email-already-in-use':
      return 'อีเมลนี้ถูกใช้งานแล้ว';
    case 'auth/weak-password':
      return 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
    case 'auth/too-many-requests':
      return 'พยายามเข้าสู่ระบบถี่เกินไป กรุณารอสักครู่แล้วลองใหม่';
    case 'auth/network-request-failed':
      return 'ไม่สามารถเชื่อมต่อเครือข่ายได้ กรุณาตรวจสอบอินเทอร์เน็ต';
    case 'auth/invalid-email':
      return 'รูปแบบอีเมลไม่ถูกต้อง';
    default:
      return err?.message || 'เกิดข้อผิดพลาดในการยืนยันตัวตน';
  }
}
