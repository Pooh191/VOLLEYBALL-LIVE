/**
 * Firebase Storage Image Upload Helper
 * Validates MIME type and max 5MB size before uploading.
 */

import { getFirebase } from '../core/firebase.js';

const MAX_BYTES = 5 * 1024 * 1024;

export async function uploadImage(folder, file) {
  if (!file) throw new Error('ไม่พบไฟล์รูปภาพ');
  if (!file.type.startsWith('image/')) throw new Error('รองรับเฉพาะไฟล์รูปภาพเท่านั้น');
  if (file.size > MAX_BYTES) throw new Error('ขนาดไฟล์ต้องไม่เกิน 5 MB');

  const { configured, storage, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase Storage');

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${folder}/${Date.now()}_${safeName}`;
  const ref = sdk.storage.ref(storage, path);
  await sdk.storage.uploadBytes(ref, file);
  return sdk.storage.getDownloadURL(ref);
}
