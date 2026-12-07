/**
 * pages/leaves.js - apply for leave (student/teacher) and approve / reject (teacher/admin)
 */
import { api, qs } from '../core/api.js';
import { state } from '../core/state.js';
import { pageHeader, tableHTML, formModal, confirmDialog, toast, esc, avatar, icons, fmtDate, statusBadge, today, modal, reveal } from '../core/ui.js';

export default {
  async render(view, params) {
    const role = state.user.role;
    const canApply = role !== 'admin';
    const canReview = role !== 'student';
    const tab = params[0] || (role === 'admin' ? 'review' : 'mine');
    view.innerHTML = `${pageHeader(role === 'admin' ? 'Leave Requests' : 'Leave', role === 'teacher' ? 'Apply for your own leave and review leave requests of students.' : role === 'admin' ? 'Approve or reject leave requests of teachers and students.' : 'Apply for leave and track its status.',
      canApply ? '<button id="apply" class="btn-primary"><i data-lucide="plus"></i>Apply for leave</button>' : '')}
      ${canApply && canReview ? `<div class="tabs mb-5"><a href="#/leaves/mine" class="tab ${tab === 'mine' ? 'active' : ''}">My requests</a><a href="#/leaves/review" class="tab ${tab === 'review' ? 'active' : ''}">Student requests</a></div>` : ''}
      <div id="body"></div>`;
    icons();
    if (canApply) document.getElementById('apply').onclick = () => formModal({
      title: 'Apply for leave', submitText: 'Submit request',
      fields: [
        { name: 'leave_type', label: 'Type', type: 'select', placeholder: false, options: (role === 'teacher' ? ['Casual', 'Medical', 'Duty', 'Earned'] : ['Medical', 'Personal', 'Event', 'Family']).map((x) => ({ value: x, label: x })) },
        { name: 'from_date', label: 'From', type: 'date', required: true, default: today() },
        { name: 'to_date', label: 'To', type: 'date', required: true, default: today() },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true, rows: 3 },
      ],
      onSubmit: async (v) => { await api('/leaves', { method: 'POST', body: v }); toast('Leave request submitted'); this.render(view, ['mine']); },
    });
    const body = document.getElementById('body');
    if (tab === 'review' && canReview) return review(body, role);
    return mine(body);
  },
};

async function mine(el) {
  const rows = (await api('/leaves/mine')).data;
  el.innerHTML = `<div class="card">${tableHTML([
    { label: 'Type', render: (l) => `<span class="badge-blue">${esc(l.leave_type)}</span>` },
    { label: 'From', render: (l) => fmtDate(l.from_date) },
    { label: 'To', render: (l) => fmtDate(l.to_date) },
    { label: 'Days', key: 'days' },
    { label: 'Reason', render: (l) => `<span class="line-clamp-2 max-w-xs text-sm">${esc(l.reason)}</span>` },
    { label: 'Status', render: (l) => `<span class="${statusBadge(l.status)}">${l.status}</span>` },
    { label: 'Remark', render: (l) => (l.review_note ? `<span class="text-xs">${esc(l.review_note)} <span class="muted">— ${esc(l.reviewer_name)}</span></span>` : '—') },
    { label: '', class: 'text-right', render: (l) => (l.status === 'Pending' ? `<button class="btn-ghost btn-sm" data-c="${l.id}">Withdraw</button>` : '') },
  ], rows, { empty: 'You have not applied for any leave', emptyIcon: 'plane' })}</div>`;
  icons();
  el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = async () => { if (await confirmDialog('Withdraw this leave request?', { okText: 'Withdraw' })) { await api('/leaves/' + b.dataset.c, { method: 'DELETE' }); toast('Request withdrawn'); mine(el); } }));
}

async function review(el, role) {
  const rows = (await api('/leaves/review')).data;
  const pending = rows.filter((r) => r.status === 'Pending');
  el.innerHTML = `
    <h3 class="mb-3 font-display text-xl font-semibold">Pending <span class="badge-amber align-middle">${pending.length}</span></h3>
    <div class="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">${pending.length ? pending.map((l) => `
      <article class="card card-pad reveal hover-lift">
        <div class="flex items-center gap-3">${avatar(l.name)}<div><p class="font-semibold">${esc(l.name)}</p><p class="text-xs muted">${l.role === 'student' ? `${esc(l.enrollment_no)} · ${esc(l.course_code)} Sem ${l.semester}` : `Teacher · ${esc(l.employee_id)}`}</p></div><span class="badge-blue ml-auto">${esc(l.leave_type)}</span></div>
        <div class="mt-4 flex items-center gap-2 rounded-xl bg-paper-100 px-3 py-2 text-sm dark:bg-night-700"><i data-lucide="calendar-days" class="h-4 w-4 text-pine-600"></i>${fmtDate(l.from_date)} → ${fmtDate(l.to_date)}<b class="ml-auto">${l.days} day${l.days > 1 ? 's' : ''}</b></div>
        <p class="mt-3 text-sm text-slate-600 dark:text-slate-300">${esc(l.reason)}</p>
        <div class="mt-4 flex gap-2"><button class="btn-primary btn-sm flex-1" data-a="${l.id}"><i data-lucide="check"></i>Approve</button><button class="btn-ghost btn-sm flex-1 hover:!text-coral-500" data-r="${l.id}"><i data-lucide="x"></i>Reject</button></div>
      </article>`).join('') : '<div class="card card-pad text-sm muted md:col-span-3">No pending requests. All caught up!</div>'}</div>
    <h3 class="mb-3 font-display text-xl font-semibold">History</h3>
    <div class="card">${tableHTML([
      { label: 'Applicant', render: (l) => `<div class="flex items-center gap-2">${avatar(l.name, 'h-8 w-8 text-[11px]')}<div><p class="text-sm font-medium">${esc(l.name)}</p><p class="text-[11px] capitalize muted">${l.role}</p></div></div>` },
      { label: 'Type', key: 'leave_type' },
      { label: 'Dates', render: (l) => `${fmtDate(l.from_date)} – ${fmtDate(l.to_date)}` },
      { label: 'Status', render: (l) => `<span class="${statusBadge(l.status)}">${l.status}</span>` },
      { label: 'Reviewed by', render: (l) => esc(l.reviewer_name || '—') },
    ], rows.filter((r) => r.status !== 'Pending'))}</div>`;
  icons(); reveal(el);
  const act = (id, status) => {
    const m = modal({ title: `${status === 'Approved' ? 'Approve' : 'Reject'} leave`, size: 'max-w-md', body: `<label class="label">Note to applicant (optional)</label><textarea id="note" class="input" rows="3" placeholder="${status === 'Approved' ? 'Approved. Cover the missed topics.' : 'Reason for rejection'}"></textarea>`, footer: `<button class="btn-ghost" data-x>Cancel</button><button class="${status === 'Approved' ? 'btn-primary' : 'btn-danger'}" data-ok>${status === 'Approved' ? 'Approve' : 'Reject'}</button>` });
    m.el.querySelector('[data-x]').onclick = m.close;
    m.el.querySelector('[data-ok]').onclick = async () => { await api(`/leaves/${id}/review`, { method: 'PUT', body: { status, review_note: m.el.querySelector('#note').value } }); m.close(); toast(`Leave ${status.toLowerCase()}`); review(el, role); };
  };
  el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => act(b.dataset.a, 'Approved')));
  el.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => act(b.dataset.r, 'Rejected')));
}
