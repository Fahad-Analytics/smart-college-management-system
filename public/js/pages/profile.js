/**
 * pages/profile.js - view / edit own profile and change password
 */
import { api } from '../core/api.js';
import { state } from '../core/state.js';
import { pageHeader, esc, icons, avatar, toast, readForm } from '../core/ui.js';

export default {
  async render(view) {
    const u = state.user;
    const facts = u.role === 'student' ? [['Enrollment no.', u.enrollment_no], ['Course', u.course_code], ['Semester', u.semester]] : u.role === 'teacher' ? [['Employee ID', u.employee_id], ['Department', u.department], ['Designation', u.designation]] : [['Role', 'Administrator'], ['Access', 'Full system']];
    view.innerHTML = `${pageHeader('My Profile', 'Your account details and password.')}
      <div class="grid gap-4 xl:grid-cols-3">
        <div class="card card-pad text-center"><div class="flex justify-center">${avatar(u.name, 'h-20 w-20 text-2xl')}</div><h3 class="mt-4 font-display text-2xl font-semibold">${esc(u.name)}</h3><p class="text-sm capitalize muted">${u.role}</p><p class="mt-1 text-sm">${esc(u.email)}</p>
          <dl class="mt-6 space-y-2 text-left text-sm">${facts.map(([k, v]) => `<div class="flex justify-between rounded-lg bg-paper-100 px-3 py-2 dark:bg-night-700"><dt class="muted">${k}</dt><dd class="font-semibold">${esc(v)}</dd></div>`).join('')}</dl></div>
        <form id="pf" class="card card-pad space-y-4"><h3 class="card-title">Edit details</h3><div><label class="label">Full name</label><input name="name" class="input" value="${esc(u.name)}"/></div><div><label class="label">Mobile</label><input name="phone" class="input" value="${esc(u.phone || '')}"/></div><button class="btn-primary"><i data-lucide="save"></i>Save</button></form>
        <form id="pw" class="card card-pad space-y-4"><h3 class="card-title">Change password</h3><div><label class="label">Current password</label><input name="current_password" type="password" class="input"/></div><div><label class="label">New password</label><input name="new_password" type="password" class="input" placeholder="At least 6 characters"/></div><p class="text-xs muted">Passwords are stored as bcrypt hashes; nobody, not even the admin, can read them.</p><button class="btn-primary"><i data-lucide="key-round"></i>Update password</button></form>
      </div>`;
    icons();
    view.querySelector('#pf').onsubmit = async (e) => { e.preventDefault(); try { const r = await api('/auth/profile', { method: 'PUT', body: readForm(e.target) }); Object.assign(state.user, r.user); document.getElementById('userName').textContent = r.user.name; toast('Profile updated'); } catch (err) { toast(err.message, 'error'); } };
    view.querySelector('#pw').onsubmit = async (e) => { e.preventDefault(); try { await api('/auth/change-password', { method: 'POST', body: readForm(e.target) }); e.target.reset(); toast('Password changed'); } catch (err) { toast(err.message, 'error'); } };
  },
};
