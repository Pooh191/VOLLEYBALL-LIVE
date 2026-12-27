/**
 * Firestore Database Service (Audited CRUD + Real-time Subscriptions)
 */

import { getFirebase } from '../core/firebase.js';
import { getCurrentAuth } from './auth-service.js';

function actorId() {
  return getCurrentAuth().user?.uid || 'anonymous';
}

export async function writeAuditLog(action, collectionName, docId, details = {}) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured || !getCurrentAuth().user) return;
  try {
    await sdk.db.addDoc(sdk.db.collection(db, 'auditLogs'), {
      action,
      collection: collectionName,
      docId: docId || '',
      details,
      userId: actorId(),
      userEmail: getCurrentAuth().user?.email || '',
      createdAt: sdk.db.serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err?.message);
  }
}

export async function createRecord(collectionName, data, customId = null) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase ใน js/core/firebase-config.js');

  const payload = {
    ...data,
    status: data.status || 'active',
    revision: 1,
    createdAt: sdk.db.serverTimestamp(),
    updatedAt: sdk.db.serverTimestamp(),
    createdBy: actorId(),
    updatedBy: actorId(),
  };

  let id;
  if (customId) {
    await sdk.db.setDoc(sdk.db.doc(db, collectionName, customId), payload);
    id = customId;
  } else {
    const ref = await sdk.db.addDoc(sdk.db.collection(db, collectionName), payload);
    id = ref.id;
  }

  await writeAuditLog('create', collectionName, id, { name: data.name || data.title || '' });
  return id;
}

export async function updateRecord(collectionName, docId, data) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase ใน js/core/firebase-config.js');

  const ref = sdk.db.doc(db, collectionName, docId);
  await sdk.db.updateDoc(ref, {
    ...data,
    updatedAt: sdk.db.serverTimestamp(),
    updatedBy: actorId(),
    revision: sdk.db.increment(1),
  });

  await writeAuditLog('update', collectionName, docId, Object.keys(data));
}

export async function upsertRecord(collectionName, docId, data) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase ใน js/core/firebase-config.js');

  await sdk.db.setDoc(
    sdk.db.doc(db, collectionName, docId),
    {
      ...data,
      updatedAt: sdk.db.serverTimestamp(),
      updatedBy: actorId(),
    },
    { merge: true }
  );
}

export async function deleteRecord(collectionName, docId) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase ใน js/core/firebase-config.js');

  await sdk.db.deleteDoc(sdk.db.doc(db, collectionName, docId));
  await writeAuditLog('delete', collectionName, docId);
}

export async function getRecord(collectionName, docId) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) return null;
  const snap = await sdk.db.getDoc(sdk.db.doc(db, collectionName, docId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listRecords(collectionName, opts = {}) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) return [];

  const constraints = [];
  if (opts.where) {
    for (const [field, op, val] of opts.where) {
      constraints.push(sdk.db.where(field, op, val));
    }
  }
  if (opts.orderBy) {
    constraints.push(sdk.db.orderBy(opts.orderBy[0], opts.orderBy[1] || 'asc'));
  }
  if (opts.limit) {
    constraints.push(sdk.db.limit(opts.limit));
  }

  const q = sdk.db.query(sdk.db.collection(db, collectionName), ...constraints);
  const snap = await sdk.db.getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function subscribeCollection(collectionName, callback, opts = {}, onError = null) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) {
    callback([]);
    return () => {};
  }

  const constraints = [];
  if (opts.where) {
    for (const [field, op, val] of opts.where) {
      constraints.push(sdk.db.where(field, op, val));
    }
  }
  if (opts.orderBy) {
    constraints.push(sdk.db.orderBy(opts.orderBy[0], opts.orderBy[1] || 'asc'));
  }
  if (opts.limit) {
    constraints.push(sdk.db.limit(opts.limit));
  }

  const q = sdk.db.query(sdk.db.collection(db, collectionName), ...constraints);
  return sdk.db.onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (err) => {
      console.error(`Firestore subscribe error (${collectionName}):`, err);
      if (onError) onError(err);
    }
  );
}

export async function subscribeDocument(collectionName, docId, callback, onError = null) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured || !docId) {
    callback(null);
    return () => {};
  }

  return sdk.db.onSnapshot(
    sdk.db.doc(db, collectionName, docId),
    (snap) => {
      callback(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    },
    (err) => {
      console.error(`Firestore doc error (${collectionName}/${docId}):`, err);
      if (onError) onError(err);
    }
  );
}
