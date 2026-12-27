/**
 * Firebase SDK v10.14.1 Modular Loader (No Build Tool Required)
 * Lazy-initializes Firebase App, Auth, Firestore, and Storage only when configured.
 */

import { FIREBASE_CONFIG, isFirebaseConfigured } from './firebase-config.js';

const SDK_VERSION = '10.14.1';
const BASE_URL = `https://www.gstatic.com/firebasejs/${SDK_VERSION}`;

let cachedPromise = null;

export { isFirebaseConfigured, FIREBASE_CONFIG };

export async function getFirebase() {
  if (!isFirebaseConfigured()) {
    return { configured: false, app: null, auth: null, db: null, storage: null, sdk: null };
  }

  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const [appMod, authMod, dbMod, storageMod] = await Promise.all([
      import(`${BASE_URL}/firebase-app.js`),
      import(`${BASE_URL}/firebase-auth.js`),
      import(`${BASE_URL}/firebase-firestore.js`),
      import(`${BASE_URL}/firebase-storage.js`),
    ]);

    const app = appMod.getApps().length
      ? appMod.getApp()
      : appMod.initializeApp(FIREBASE_CONFIG);

    const auth = authMod.getAuth(app);
    const db = dbMod.getFirestore(app);
    const storage = storageMod.getStorage(app);

    return {
      configured: true,
      app,
      auth,
      db,
      storage,
      sdk: {
        auth: authMod,
        db: dbMod,
        storage: storageMod,
      },
    };
  })();

  try {
    return await cachedPromise;
  } catch (err) {
    cachedPromise = null;
    throw err;
  }
}
