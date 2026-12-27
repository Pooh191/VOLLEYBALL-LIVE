import { initAppShell } from '../components/shell.js';
import { showToast } from '../components/toast.js';
import { ROLES, getRoleLabel } from '../core/config.js';
import { subscribeAuth } from '../services/auth-service.js';
import { subscribeCollection, updateRecord } from '../services/db-service.js';
import { escapeHTML, qs, qsa } from '../utils/dom.js';

initAppShell({ section: 'admin', activeId: 'admin-users', pageTitle: 'Users & RBAC Permissions' });

const tbody = qs('#users-tbody');
const emptyEl = qs('#users-empty');
const tableWrap = qs('#users-table-wrap');
let unsubUsers = null;

subscribeAuth(({ user, profile }) => {
  if (unsubUsers) {
    unsubUsers();
    unsubUsers = null;
  }

  if (!user) {
    tableWrap.hidden = true;
    emptyEl.hidden = false;
    emptyEl.querySelector('.empty-state__title').textContent = 'กรุณาเข้าสู่ระบบก่อน';
    emptyEl.querySelector('.empty-state__desc').textContent =
      'หน้านี้สำหรับผู้ดูแลระบบสิทธิ์ admin / super_admin เท่านั้น';
    return;
  }

  const role = profile?.role || 'viewer';
  if (role !== 'super_admin' && role !== 'admin') {
    tableWrap.hidden = true;
    emptyEl.hidden = false;
    emptyEl.querySelector('.empty-state__title').textContent = `บัญชีของคุณมีตำแหน่ง "${getRoleLabel(role)}" (ยังไม่ใช่ผู้ดูแลสูงสุด)`;
    emptyEl.querySelector('.empty-state__desc').innerHTML =
      `หากต้องการตั้งบัญชีนี้เป็นผู้ดูแลสูงสุดครั้งแรก ให้ไปที่ Firebase Console → Firestore Database → คอลเลกชัน <code>users</code> → Document ID: <code>${escapeHTML(user.uid)}</code> → แก้ฟิลด์ <code>role</code> เป็น <code>super_admin</code>`;
    return;
  }

  subscribeCollection(
    'users',
    (items) => {
      if (!items.length) {
        emptyEl.hidden = false;
        tableWrap.hidden = true;
        return;
      }
      emptyEl.hidden = true;
      tableWrap.hidden = false;
      tbody.innerHTML = items
        .map(
          (u) => `
          <tr>
            <td><strong>${escapeHTML(u.displayName || '-')}</strong></td>
            <td class="mono text-xs">${escapeHTML(u.email || '-')}</td>
            <td>
              <select class="select" data-role-user="${escapeHTML(u.id)}" style="min-height:34px; width:190px;">
                ${ROLES.map((r) => `<option value="${r.id}" ${u.role === r.id ? 'selected' : ''}>${escapeHTML(r.label)}</option>`).join('')}
              </select>
            </td>
            <td><span class="badge badge--ready">${u.status === 'active' || !u.status ? 'ใช้งานอยู่' : escapeHTML(u.status)}</span></td>
          </tr>
        `
        )
        .join('');

      qsa('[data-role-user]', tbody).forEach((sel) => {
        sel.addEventListener('change', async () => {
          try {
            await updateRecord('users', sel.dataset.roleUser, { role: sel.value });
            showToast({ title: 'อัปเดตสิทธิ์ผู้ใช้แล้ว', message: sel.value, type: 'success' });
          } catch (err) {
            showToast({
              title: 'เปลี่ยนสิทธิ์ไม่สำเร็จ',
              message: 'ต้องเป็นผู้ใช้งานสิทธิ์ Super Admin เท่านั้น (' + err.message + ')',
              type: 'danger',
              duration: 5000,
            });
          }
        });
      });
    },
    {},
    (err) => {
      tableWrap.hidden = true;
      emptyEl.hidden = false;
      emptyEl.querySelector('.empty-state__title').textContent = 'ต้องเข้าสู่ระบบด้วยสิทธิ์ Admin / Super Admin';
      emptyEl.querySelector('.empty-state__desc').textContent = err.message;
    }
  ).then((u) => {
    unsubUsers = u;
  });
});
