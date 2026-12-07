/**
 * pages/notices.js - notice board (admin/teacher can post; everyone reads)
 */
import { api, qs } from '../core/api.js';
import { state } from '../core/state.js';
import { pageHeader, formModal, confirmDialog, toast, esc, icons, timeAgo, fmtDate, debounce, emptyState, reveal } from '../core/ui.js';

const CATS = ['General', 'Academic', 'Examination', 'Fees', 'Event', 'Sports', 'Library', 'Holiday', 'Meeting'];
const CAT_ICON = { General: 'megaphone', Academic: 'book-open', Examination: 'file-badge-2', Fees: 'wallet', Event: 'party-popper', Sports: 'trophy', Library: 'library-big', Holiday: 'sun', Meeting: 'users-round' };

export default {
  async render(view) {
    const canPost = state.user.role !== 'student';
    const f = { q: '', category: '' };
    const fields = [
      { name: 'title', label: 'Title', required: true, col: 2 },
      { name: 'body', label: 'Message', type: 'textarea', required: true, rows: 5 },
      { name: 'category', label: 'Category', type: 'select', options: CATS.map((c) => ({ value: c, label: c })), placeholder: false },
      { name: 'audience', label: 'Visible to', type: 'select', placeholder: false, options: state.user.role === 'admin' ? [{ value: 'all', label: 'Everyone' }, { value: 'student', label: 'Students only' }, { value: 'teacher', label: 'Teachers only' }] : [{ value: 'student', label: 'Students only' }, { value: 'all', label: 'Everyone' }] },
      { name: 'is_pinned', label: 'Pin to top', type: 'checkbox' },
    ];
    view.innerHTML = `${pageHeader('Notice Board', 'Announcements from the college office and faculty.', canPost ? '<button id="add" class="btn-primary"><i data-lucide="megaphone"></i>Post notice</button>' : '')}
      <div class="mb-5 flex flex-wrap gap-3"><div class="relative min-w-[240px] flex-1 sm:max-w-sm"><i data-lucide="search" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"></i><input id="q" class="input pl-9" placeholder="Search notices"/></div>
      <select id="cat" class="input w-auto"><option value="">All categories</option>${CATS.map((c) => `<option>${c}</option>`).join('')}</select></div>
      <div id="list" class="grid gap-4 lg:grid-cols-2"></div>`;
    icons();
    const load = async () => {
      const rows = (await api('/notices' + qs(f))).data;
      const list = document.getElementById('list');
      list.innerHTML = rows.length ? rows.map((n) => `
        <article class="card card-pad reveal hover-lift relative ${n.is_pinned ? 'ring-1 ring-marigold-300 dark:ring-marigold-700/50' : ''}">
          ${n.is_pinned ? '<span class="absolute right-5 top-5 badge-amber"><i data-lucide="pin" class="h-3 w-3"></i>Pinned</span>' : ''}
          <div class="flex items-center gap-3"><span class="kpi-icon bg-pine-50 text-pine-700 dark:bg-pine-900/40 dark:text-pine-200"><i data-lucide="${CAT_ICON[n.category] || 'megaphone'}"></i></span>
            <div><p class="text-xs font-semibold text-pine-700 dark:text-pine-300">${esc(n.category)} · ${n.audience === 'all' ? 'Everyone' : n.audience === 'student' ? 'Students' : 'Teachers'}</p><p class="text-xs muted">${fmtDate(n.created_at)} · ${timeAgo(n.created_at)}</p></div></div>
          <h3 class="mt-4 font-display text-xl font-semibold leading-snug">${esc(n.title)}</h3>
          <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">${esc(n.body)}</p>
          <div class="mt-4 flex items-center justify-between border-t border-paper-200 pt-3 text-xs muted dark:border-night-700"><span>— ${esc(n.author || 'Office')}</span>
          ${canPost && (state.user.role === 'admin' || n.created_by === state.user.id) ? `<span><button class="icon-btn h-8 w-8" data-e="${n.id}"><i data-lucide="pencil"></i></button><button class="icon-btn h-8 w-8 hover:!text-coral-500" data-d="${n.id}"><i data-lucide="trash-2"></i></button></span>` : ''}</div>
        </article>`).join('') : `<div class="card lg:col-span-2">${emptyState('No notices found', 'megaphone')}</div>`;
      icons(); reveal(list);
      list.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => { const n = rows.find((x) => x.id === Number(b.dataset.e)); formModal({ title: 'Edit notice', fields, values: n, onSubmit: async (v) => { await api('/notices/' + n.id, { method: 'PUT', body: v }); toast('Notice updated'); load(); } }); }));
      list.querySelectorAll('[data-d]').forEach((b) => (b.onclick = async () => { if (await confirmDialog('Delete this notice?')) { await api('/notices/' + b.dataset.d, { method: 'DELETE' }); toast('Notice deleted'); load(); } }));
    };
    document.getElementById('q').addEventListener('input', debounce((e) => { f.q = e.target.value; load(); }));
    document.getElementById('cat').onchange = (e) => { f.category = e.target.value; load(); };
    if (canPost) document.getElementById('add').onclick = () => formModal({ title: 'Post a notice', fields, submitText: 'Publish', onSubmit: async (v) => { await api('/notices', { method: 'POST', body: v }); toast('Notice published'); load(); } });
    load();
  },
};
