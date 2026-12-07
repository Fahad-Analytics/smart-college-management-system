/**
 * pages/teachers.js - Teacher management (admin)
 */
import { api, qs } from '../core/api.js';
import { invalidate } from '../core/state.js';
import { pageHeader, formModal, confirmDialog, toast, esc, avatar, debounce, icons, emptyState, fmtDate, inr, download, reveal } from '../core/ui.js';

const DEPTS = ['CS & IT', 'Management', 'Commerce', 'Humanities', 'Science'];
const DESIG = ['Professor', 'Associate Professor', 'Assistant Professor', 'Guest Faculty', 'Lab Instructor'];
const fields = [
  { name: 'name', label: 'Full name', required: true, placeholder: 'e.g. Dr. Neha Sharma' },
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'employee_id', label: 'Employee ID', required: true, placeholder: 'EMP113' },
  { name: 'phone', label: 'Mobile' },
  { name: 'department', label: 'Department', type: 'select', required: true, options: DEPTS.map((d) => ({ value: d, label: d })) },
  { name: 'designation', label: 'Designation', type: 'select', required: true, options: DESIG.map((d) => ({ value: d, label: d })) },
  { name: 'qualification', label: 'Qualification', placeholder: 'M.Tech (CSE), UGC-NET' },
  { name: 'joining_date', label: 'Joining date', type: 'date' },
  { name: 'salary', label: 'Monthly salary (₹)', type: 'number' },
  { name: 'password', label: 'Login password', type: 'password', help: 'Blank = default Teacher@123 (or unchanged when editing)' },
];

export default {
  async render(view) {
    const f = { q: '', department: '' };
    view.innerHTML = `${pageHeader('Teachers', 'Faculty profiles, subjects they teach and their login accounts.',
      `<button id="exp" class="btn-ghost"><i data-lucide="download"></i>Export CSV</button><button id="add" class="btn-primary"><i data-lucide="user-plus"></i>Add teacher</button>`)}
      <div class="mb-5 flex flex-wrap gap-3">
        <div class="relative min-w-[240px] flex-1 sm:max-w-sm"><i data-lucide="search" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"></i><input id="q" class="input pl-9" placeholder="Search teachers"/></div>
        <div id="deptTabs" class="tabs"><button class="tab active" data-d="">All</button>${DEPTS.slice(0, 3).map((d) => `<button class="tab" data-d="${d}">${d}</button>`).join('')}</div>
      </div>
      <div id="grid" class="grid gap-4 md:grid-cols-2 xl:grid-cols-3"></div>`;
    icons();
    const load = async () => {
      const rows = (await api('/teachers' + qs(f))).data;
      const grid = document.getElementById('grid');
      grid.innerHTML = rows.length ? rows.map((t) => `
        <article class="card card-pad hover-lift reveal group">
          <div class="flex items-start gap-4">${avatar(t.name, 'h-14 w-14 text-base')}
            <div class="min-w-0 flex-1"><h3 class="truncate font-semibold text-slate-900 dark:text-white">${esc(t.name)}</h3><p class="text-sm muted">${esc(t.designation)}</p>
              <div class="mt-2 flex flex-wrap gap-1.5"><span class="badge-green">${esc(t.department)}</span><span class="badge-gray font-mono">${esc(t.employee_id)}</span></div></div>
            <div class="flex gap-1 opacity-60 transition group-hover:opacity-100"><button class="icon-btn" data-edit="${t.id}" title="Edit"><i data-lucide="pencil"></i></button><button class="icon-btn hover:!text-coral-500" data-del="${t.id}" title="Delete"><i data-lucide="trash-2"></i></button></div>
          </div>
          <dl class="mt-5 grid grid-cols-2 gap-3 border-t border-paper-200 pt-4 text-xs dark:border-night-700">
            <div><dt class="muted">Qualification</dt><dd class="mt-0.5 font-medium">${esc(t.qualification || '—')}</dd></div>
            <div><dt class="muted">Joined</dt><dd class="mt-0.5 font-medium">${fmtDate(t.joining_date)}</dd></div>
            <div class="col-span-2"><dt class="muted">Subjects (${t.subject_count})</dt><dd class="mt-1 flex flex-wrap gap-1">${(t.subject_codes || '—').split(', ').map((c) => `<span class="rounded-md bg-paper-200 px-1.5 py-0.5 font-mono text-[10.5px] dark:bg-night-700">${esc(c)}</span>`).join('')}</dd></div>
          </dl>
          <div class="mt-4 flex items-center gap-4 text-xs muted"><span class="flex items-center gap-1.5"><i data-lucide="mail" class="h-3.5 w-3.5"></i>${esc(t.email)}</span><span class="flex items-center gap-1.5"><i data-lucide="phone" class="h-3.5 w-3.5"></i>${esc(t.phone || '—')}</span></div>
        </article>`).join('') : `<div class="card md:col-span-3">${emptyState('No teachers found', 'user-x')}</div>`;
      icons(); reveal(grid);
      grid.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => {
        const t = rows.find((r) => r.id === Number(b.dataset.edit));
        formModal({ title: `Edit · ${esc(t.name)}`, fields, values: t, onSubmit: async (v) => { await api('/teachers/' + t.id, { method: 'PUT', body: v }); toast('Teacher updated'); invalidate('teachers'); load(); } });
      }));
      grid.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
        if (await confirmDialog('Remove this teacher? Their subjects will become unassigned.')) { await api('/teachers/' + b.dataset.del, { method: 'DELETE' }); toast('Teacher removed'); invalidate('teachers'); load(); }
      }));
    };
    document.getElementById('q').addEventListener('input', debounce((e) => { f.q = e.target.value; load(); }));
    document.querySelectorAll('#deptTabs .tab').forEach((b) => (b.onclick = () => { document.querySelectorAll('#deptTabs .tab').forEach((x) => x.classList.remove('active')); b.classList.add('active'); f.department = b.dataset.d; load(); }));
    document.getElementById('add').onclick = () => formModal({ title: 'Add teacher', fields, submitText: 'Add teacher', onSubmit: async (v) => { await api('/teachers', { method: 'POST', body: v }); toast('Teacher added'); invalidate('teachers'); load(); } });
    document.getElementById('exp').onclick = () => download('/api/reports/teachers.csv');
    load();
  },
};
