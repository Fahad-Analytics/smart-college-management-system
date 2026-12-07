/**
 * pages/students.js - Student management (admin: full CRUD, teacher: read-only list of their classes)
 */
import { api, qs } from '../core/api.js';
import { state, getCourses, courseOptions } from '../core/state.js';
import { pageHeader, tableHTML, formModal, confirmDialog, toast, esc, avatar, debounce, modal, icons, pctBadge, inr, fmtDate, semesterOptions, skeleton, download } from '../core/ui.js';

const filters = { q: '', course_id: '', semester: '', gender: '', page: 1 };

function studentFields(courses) {
  return [
    { name: 'name', label: 'Full name', required: true, placeholder: 'e.g. Ananya Sharma' },
    { name: 'email', label: 'Email', type: 'email', required: true, placeholder: 'name@student.college.edu' },
    { name: 'enrollment_no', label: 'Enrollment no.', required: true, placeholder: 'GU26BCA019' },
    { name: 'roll_no', label: 'Roll no.' },
    { name: 'course_id', label: 'Course', type: 'select', required: true, options: courseOptions(courses) },
    { name: 'semester', label: 'Semester', type: 'select', required: true, options: semesterOptions(6) },
    { name: 'section', label: 'Section', type: 'select', options: [{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }], placeholder: false },
    { name: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'].map((g) => ({ value: g, label: g })) },
    { name: 'dob', label: 'Date of birth', type: 'date' },
    { name: 'phone', label: 'Mobile', placeholder: '10 digit number' },
    { name: 'guardian_name', label: "Father's / Guardian's name" },
    { name: 'guardian_phone', label: 'Guardian mobile' },
    { name: 'city', label: 'City' },
    { name: 'admission_year', label: 'Admission year', type: 'number', default: new Date().getFullYear() },
    { name: 'address', label: 'Address', col: 2 },
    { name: 'password', label: 'Login password', type: 'password', help: 'Leave blank to use the default password Student@123 (or keep the current one while editing).', col: 2 },
  ];
}

export default {
  async render(view) {
    const isAdmin = state.user.role === 'admin';
    const courses = await getCourses();
    let classChips = '';
    if (!isAdmin) {
      const subs = (await api('/subjects?mine=1')).data.filter((s) => s.student_count > 0);
      const classes = [...new Map(subs.map((s) => [`${s.course_id}-${s.semester}`, s])).values()];
      if (!filters.course_id && classes[0]) { filters.course_id = classes[0].course_id; filters.semester = classes[0].semester; }
      classChips = `<div class="mb-4 flex flex-wrap gap-2">${classes.map((c) => `<button data-class="${c.course_id}-${c.semester}" class="class-chip btn-ghost btn-sm ${String(filters.course_id) === String(c.course_id) && String(filters.semester) === String(c.semester) ? '!border-pine-500 !text-pine-700 dark:!text-pine-300' : ''}"><i data-lucide="users-round"></i>${c.course_code} · Sem ${c.semester}</button>`).join('')}</div>`;
    }
    view.innerHTML = `
      ${pageHeader(isAdmin ? 'Students' : 'My Students', isAdmin ? 'Admissions, profiles and login accounts of every student.' : 'Students of the classes you teach.',
        isAdmin ? `<button id="exportBtn" class="btn-ghost"><i data-lucide="download"></i>Export CSV</button><button id="addBtn" class="btn-primary"><i data-lucide="user-plus"></i>Add student</button>` : '')}
      ${classChips}
      <div class="card">
        <div class="flex flex-wrap items-center gap-3 border-b border-paper-200 p-4 dark:border-night-700">
          <div class="relative min-w-[220px] flex-1"><i data-lucide="search" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"></i>
            <input id="q" class="input pl-9" placeholder="Search by name, enrollment no., email or city" value="${esc(filters.q)}"/></div>
          <select id="course" class="input w-auto"><option value="">All courses</option>${courses.map((c) => `<option value="${c.id}" ${String(filters.course_id) === String(c.id) ? 'selected' : ''}>${c.code}</option>`).join('')}</select>
          <select id="sem" class="input w-auto"><option value="">All semesters</option>${semesterOptions(6).map((o) => `<option value="${o.value}" ${String(filters.semester) === String(o.value) ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
          <select id="gender" class="input w-auto"><option value="">Any gender</option><option>Male</option><option>Female</option><option>Other</option></select>
          <span id="count" class="ml-auto text-sm muted"></span>
        </div>
        <div id="table">${skeleton(6)}</div>
        <div id="pager" class="flex items-center justify-between p-4 text-sm"></div>
      </div>`;
    icons();

    const load = async () => {
      const res = await api('/students' + qs({ ...filters, limit: 10 }));
      document.getElementById('count').textContent = `${res.total} student${res.total === 1 ? '' : 's'}`;
      const cols = [
        { label: 'Student', render: (s) => `<div class="flex items-center gap-3">${avatar(s.name)}<div><p class="font-semibold text-slate-900 dark:text-white">${esc(s.name)}</p><p class="text-xs muted">${esc(s.email)}</p></div></div>` },
        { label: 'Enrollment', render: (s) => `<span class="font-mono text-xs">${esc(s.enrollment_no)}</span>` },
        { label: 'Course', render: (s) => `<span class="badge-green">${esc(s.course_code)}</span> <span class="text-xs muted">Sem ${s.semester} · ${esc(s.section)}</span>` },
        { label: 'Gender', key: 'gender' },
        { label: 'Mobile', render: (s) => `<span class="font-mono text-xs">${esc(s.phone || '—')}</span>` },
        { label: 'City', key: 'city' },
        { label: '', class: 'text-right', render: (s) => `<div class="flex justify-end gap-1">
            <button class="icon-btn" data-view="${s.id}" title="View"><i data-lucide="eye"></i></button>
            ${isAdmin ? `<button class="icon-btn" data-edit="${s.id}" title="Edit"><i data-lucide="pencil"></i></button><button class="icon-btn hover:!text-coral-500" data-del="${s.id}" title="Delete"><i data-lucide="trash-2"></i></button>` : ''}</div>` },
      ];
      document.getElementById('table').innerHTML = tableHTML(cols, res.data, { empty: 'No students match these filters', emptyIcon: 'search-x' });
      document.getElementById('pager').innerHTML = res.pages > 1 ? `<span class="muted">Page ${res.page} of ${res.pages}</span><div class="flex gap-2">
        <button class="btn-ghost btn-sm" data-page="${res.page - 1}" ${res.page <= 1 ? 'disabled' : ''}><i data-lucide="chevron-left"></i>Prev</button>
        <button class="btn-ghost btn-sm" data-page="${res.page + 1}" ${res.page >= res.pages ? 'disabled' : ''}>Next<i data-lucide="chevron-right"></i></button></div>` : '';
      icons();
      gsap.from('#table tbody tr', { opacity: 0, y: 6, duration: 0.35, stagger: 0.025 });
    };

    const debounced = debounce(() => { filters.page = 1; load(); });
    document.getElementById('q').addEventListener('input', (e) => { filters.q = e.target.value; debounced(); });
    document.getElementById('course').onchange = (e) => { filters.course_id = e.target.value; filters.page = 1; load(); };
    document.getElementById('sem').onchange = (e) => { filters.semester = e.target.value; filters.page = 1; load(); };
    document.getElementById('gender').onchange = (e) => { filters.gender = e.target.value; filters.page = 1; load(); };
    view.querySelectorAll('.class-chip').forEach((b) => (b.onclick = () => { [filters.course_id, filters.semester] = b.dataset.class.split('-'); this.render(view); }));

    view.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.page) { filters.page = Number(b.dataset.page); load(); }
      if (b.dataset.view) showProfile(b.dataset.view);
      if (b.dataset.edit) {
        const s = (await api('/students/' + b.dataset.edit)).data;
        formModal({ title: `Edit · ${esc(s.name)}`, fields: studentFields(courses), values: s, onSubmit: async (v) => { await api('/students/' + s.id, { method: 'PUT', body: v }); toast('Student updated'); load(); } });
      }
      if (b.dataset.del) {
        if (await confirmDialog('Delete this student? Their attendance, marks, fee and library records will also be removed. This cannot be undone.')) {
          try { await api('/students/' + b.dataset.del, { method: 'DELETE' }); toast('Student deleted'); load(); } catch (err) { toast(err.message, 'error'); }
        }
      }
    });
    if (isAdmin) {
      document.getElementById('addBtn').onclick = () => formModal({ title: 'Add new student', fields: studentFields(courses), submitText: 'Add student',
        onSubmit: async (v) => { await api('/students', { method: 'POST', body: v }); toast('Student added successfully'); load(); } });
      document.getElementById('exportBtn').onclick = () => download('/api/reports/students.csv');
    }
    load();
  },
};

async function showProfile(id) {
  const m = modal({ title: 'Student profile', size: 'max-w-2xl', body: skeleton(5) });
  const s = (await api('/students/' + id)).data;
  const att = await api('/attendance/student/' + id);
  m.body.innerHTML = `
    <div class="flex items-center gap-4">${avatar(s.name, 'h-16 w-16 text-xl')}<div><h4 class="font-display text-2xl font-semibold">${esc(s.name)}</h4>
      <p class="text-sm muted">${esc(s.course_name)} · Semester ${s.semester} · Section ${esc(s.section)}</p><p class="font-mono text-xs text-pine-700 dark:text-pine-300">${esc(s.enrollment_no)}</p></div></div>
    <div class="mt-5 grid grid-cols-3 gap-3">
      <div class="rounded-xl bg-paper-100 p-3 dark:bg-night-700"><p class="eyebrow">Attendance</p><p class="mt-1 text-xl font-bold">${s.attendance_pct ?? '—'}%</p></div>
      <div class="rounded-xl bg-paper-100 p-3 dark:bg-night-700"><p class="eyebrow">Fee paid</p><p class="mt-1 text-xl font-bold">${inr(s.fee_paid)}</p></div>
      <div class="rounded-xl bg-paper-100 p-3 dark:bg-night-700"><p class="eyebrow">Fee due</p><p class="mt-1 text-xl font-bold ${s.fee_due ? 'text-coral-500' : 'text-pine-600'}">${inr(s.fee_due)}</p></div>
    </div>
    <dl class="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
      ${[['Email', s.email], ['Mobile', s.phone], ['Gender', s.gender], ['Date of birth', fmtDate(s.dob)], ['Guardian', s.guardian_name], ['Guardian mobile', s.guardian_phone], ['Address', `${s.address || ''}, ${s.city || ''}`], ['Admission year', s.admission_year]]
        .map(([k, v]) => `<div><dt class="text-xs muted">${k}</dt><dd class="font-medium">${esc(v || '—')}</dd></div>`).join('')}
    </dl>
    <h5 class="mt-6 text-sm font-bold">Subject-wise attendance</h5>
    <div class="mt-2 space-y-2">${att.subjects.map((x) => `<div class="flex items-center gap-3 text-sm"><span class="w-20 font-mono text-xs">${esc(x.code)}</span><div class="h-2 flex-1 rounded-full bg-paper-200 dark:bg-night-700"><div class="h-2 rounded-full ${x.is_low ? 'bg-coral-500' : 'bg-pine-500'}" style="width:${x.percentage}%"></div></div>${pctBadge(x.percentage)}</div>`).join('')}</div>`;
  icons();
}
