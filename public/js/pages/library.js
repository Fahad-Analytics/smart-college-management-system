/**
 * pages/library.js - book catalogue, issue / return with late fine (₹5 per day after 14 days)
 */
import { api, qs } from '../core/api.js';
import { state } from '../core/state.js';
import { pageHeader, tableHTML, formModal, confirmDialog, toast, esc, avatar, icons, fmtDate, debounce, kpi, countUp, reveal, inr, download, emptyState } from '../core/ui.js';

const bookFields = [
  { name: 'title', label: 'Title', required: true, col: 2 },
  { name: 'author', label: 'Author(s)', required: true },
  { name: 'publisher', label: 'Publisher' },
  { name: 'isbn', label: 'ISBN' },
  { name: 'category', label: 'Category', placeholder: 'Programming' },
  { name: 'total_copies', label: 'Total copies', type: 'number', default: 1 },
  { name: 'shelf', label: 'Shelf / rack', placeholder: 'R2-S3' },
];

export default {
  async render(view, params) {
    const role = state.user.role;
    const tab = params[0] || (role === 'student' ? 'mine' : 'books');
    const tabs = role === 'admin' ? [['books', 'Catalogue'], ['issues', 'Issue register']] : role === 'student' ? [['mine', 'My books'], ['books', 'Catalogue']] : [['books', 'Catalogue']];
    view.innerHTML = `${pageHeader('Library', 'Central library of the college. Loan period 14 days · fine ₹5 per late day · max 3 books per student.',
      role === 'admin' ? '<button id="exp" class="btn-ghost"><i data-lucide="download"></i>Export</button><button id="issueBtn" class="btn-accent"><i data-lucide="book-up"></i>Issue book</button><button id="addBook" class="btn-primary"><i data-lucide="book-plus"></i>Add book</button>' : '')}
      ${tabs.length > 1 ? `<div class="tabs mb-5">${tabs.map(([k, l]) => `<a href="#/library/${k}" class="tab ${tab === k ? 'active' : ''}">${l}</a>`).join('')}</div>` : ''}
      <div id="body"></div>`;
    icons();
    const body = document.getElementById('body');
    if (role === 'admin') {
      document.getElementById('addBook').onclick = () => formModal({ title: 'Add book', fields: bookFields, onSubmit: async (v) => { await api('/library/books', { method: 'POST', body: v }); toast('Book added'); this.render(view, params); } });
      document.getElementById('issueBtn').onclick = () => issueModal(() => this.render(view, ['issues']));
      document.getElementById('exp').onclick = () => download('/api/reports/library.csv');
    }
    if (tab === 'issues') return issues(body);
    if (tab === 'mine') return mine(body);
    return catalogue(body, role);
  },
};

async function catalogue(el, role) {
  const f = { q: '', category: '' };
  el.innerHTML = `<div class="mb-4 flex flex-wrap gap-3"><div class="relative min-w-[240px] flex-1 sm:max-w-md"><i data-lucide="search" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"></i><input id="q" class="input pl-9" placeholder="Search title, author or ISBN"/></div><select id="cat" class="input w-auto"><option value="">All categories</option></select></div><div id="books" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"></div>`;
  icons();
  const spines = ['from-pine-600 to-pine-800', 'from-marigold-400 to-marigold-600', 'from-sky-500 to-sky-700', 'from-violet-500 to-violet-700', 'from-rose-500 to-rose-700', 'from-emerald-500 to-emerald-700'];
  let first = true;
  const load = async () => {
    const res = await api('/library/books' + qs(f));
    if (first) { el.querySelector('#cat').innerHTML += res.categories.map((c) => `<option>${esc(c)}</option>`).join(''); first = false; }
    const box = el.querySelector('#books');
    box.innerHTML = res.data.length ? res.data.map((b, i) => `
      <article class="card reveal hover-lift group flex overflow-hidden">
        <div class="w-3 shrink-0 bg-gradient-to-b ${spines[b.id % spines.length]}"></div>
        <div class="flex flex-1 flex-col p-4">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-pine-700 dark:text-pine-300">${esc(b.category || 'General')}</p>
          <h3 class="mt-1 line-clamp-2 font-semibold leading-snug">${esc(b.title)}</h3>
          <p class="mt-1 line-clamp-1 text-xs muted">${esc(b.author)}</p>
          <p class="text-[11px] muted">${esc(b.publisher || '')}</p>
          <div class="mt-auto flex items-center justify-between pt-4">
            <span class="${b.available_copies ? 'badge-green' : 'badge-red'}">${b.available_copies}/${b.total_copies} available</span>
            ${role === 'admin' ? `<span class="opacity-60 transition group-hover:opacity-100"><button class="icon-btn h-8 w-8" data-e="${b.id}"><i data-lucide="pencil"></i></button><button class="icon-btn h-8 w-8 hover:!text-coral-500" data-d="${b.id}"><i data-lucide="trash-2"></i></button></span>` : `<span class="font-mono text-[11px] muted">${esc(b.shelf || '')}</span>`}
          </div></div></article>`).join('') : `<div class="card sm:col-span-4">${emptyState('No books found', 'book-x')}</div>`;
    icons(); reveal(box);
    box.querySelectorAll('[data-e]').forEach((x) => (x.onclick = () => { const b = res.data.find((r) => r.id === Number(x.dataset.e)); formModal({ title: 'Edit book', fields: bookFields, values: b, onSubmit: async (v) => { await api('/library/books/' + b.id, { method: 'PUT', body: v }); toast('Book updated'); load(); } }); }));
    box.querySelectorAll('[data-d]').forEach((x) => (x.onclick = async () => { if (await confirmDialog('Delete this book from the catalogue?')) { try { await api('/library/books/' + x.dataset.d, { method: 'DELETE' }); toast('Book deleted'); load(); } catch (e) { toast(e.message, 'error'); } } }));
  };
  el.querySelector('#q').addEventListener('input', debounce((e) => { f.q = e.target.value; load(); }));
  el.querySelector('#cat').onchange = (e) => { f.category = e.target.value; load(); };
  load();
}

async function issues(el) {
  let status = 'issued';
  el.innerHTML = `<div class="card"><div class="flex flex-wrap items-center gap-3 border-b border-paper-200 p-4 dark:border-night-700"><div id="st" class="tabs">${[['issued', 'Currently issued'], ['overdue', 'Overdue'], ['returned', 'Returned'], ['', 'All']].map(([k, l]) => `<button class="tab ${k === status ? 'active' : ''}" data-k="${k}">${l}</button>`).join('')}</div></div><div id="tbl"></div></div>`;
  const load = async () => {
    const res = await api('/library/issues' + qs({ status }));
    el.querySelector('#tbl').innerHTML = tableHTML([
      { label: 'Book', render: (r) => `<p class="font-semibold">${esc(r.title)}</p><p class="text-xs muted">${esc(r.author)}</p>` },
      { label: 'Student', render: (r) => `<div class="flex items-center gap-2">${avatar(r.student_name, 'h-8 w-8 text-[11px]')}<div><p class="text-sm font-medium">${esc(r.student_name)}</p><p class="font-mono text-[11px] muted">${esc(r.enrollment_no)}</p></div></div>` },
      { label: 'Issued', render: (r) => fmtDate(r.issue_date) },
      { label: 'Due', render: (r) => `<span class="${r.is_overdue ? 'font-semibold text-coral-500' : ''}">${fmtDate(r.due_date)}</span>` },
      { label: 'Status', render: (r) => (r.return_date ? `<span class="badge-gray">Returned ${fmtDate(r.return_date)}</span>` : r.is_overdue ? `<span class="badge-red">${r.overdue_days} days late</span>` : '<span class="badge-green">With student</span>') },
      { label: 'Fine', render: (r) => (r.current_fine ? `<b class="text-coral-500">${inr(r.current_fine)}</b>` : '—') },
      { label: '', class: 'text-right', render: (r) => (r.return_date ? '' : `<button class="btn-primary btn-sm" data-ret="${r.id}"><i data-lucide="book-down"></i>Return</button>`) },
    ], res.data, { empty: 'Nothing here', emptyIcon: 'library-big' });
    icons();
    el.querySelectorAll('[data-ret]').forEach((b) => (b.onclick = async () => { const r = await api('/library/return/' + b.dataset.ret, { method: 'POST' }); toast(r.message); load(); }));
  };
  el.querySelectorAll('#st .tab').forEach((b) => (b.onclick = () => { el.querySelectorAll('#st .tab').forEach((x) => x.classList.remove('active')); b.classList.add('active'); status = b.dataset.k; load(); }));
  load();
}

async function mine(el) {
  const res = await api('/library/issues');
  const out = res.data.filter((r) => !r.return_date);
  const fine = out.reduce((a, r) => a + r.current_fine, 0) + res.data.filter((r) => r.return_date).reduce((a, r) => a + r.fine, 0);
  el.innerHTML = `<div class="mb-4 grid gap-4 sm:grid-cols-3">${kpi({ label: 'Books with me', value: out.length, icon: 'book-open', caption: `max ${res.rules.max_books} at a time` })}${kpi({ label: 'Overdue', value: out.filter((r) => r.is_overdue).length, icon: 'alarm-clock', tone: 'coral', caption: 'return them soon' })}${kpi({ label: 'Total fine', value: fine, prefix: '₹', icon: 'indian-rupee', tone: 'marigold', caption: `₹${res.rules.fine_per_day} per late day` })}</div>
    <div class="card">${tableHTML([
      { label: 'Book', render: (r) => `<p class="font-semibold">${esc(r.title)}</p><p class="text-xs muted">${esc(r.author)}</p>` },
      { label: 'Issued on', render: (r) => fmtDate(r.issue_date) },
      { label: 'Due date', render: (r) => fmtDate(r.due_date) },
      { label: 'Status', render: (r) => (r.return_date ? `<span class="badge-gray">Returned</span>` : r.is_overdue ? `<span class="badge-red">${r.overdue_days} days late</span>` : '<span class="badge-green">Issued</span>') },
      { label: 'Fine', render: (r) => (r.current_fine ? inr(r.current_fine) : '—') },
    ], res.data, { empty: 'You have not borrowed any book yet', emptyIcon: 'library-big' })}</div>`;
  icons(); countUp(el); reveal(el);
}

async function issueModal(done) {
  const books = (await api('/library/books')).data.filter((b) => b.available_copies > 0);
  formModal({
    title: 'Issue a book', submitText: 'Issue book', size: 'max-w-xl',
    fields: [
      { name: 'enrollment_no', label: 'Student enrollment no.', required: true, placeholder: 'GU24BCA001', col: 2 },
      { name: 'book_id', label: 'Book', type: 'select', required: true, col: 2, options: books.map((b) => ({ value: b.id, label: `${b.title} — ${b.author} (${b.available_copies} left)` })) },
    ],
    onSubmit: async (v) => { const r = await api('/library/issue', { method: 'POST', body: v }); toast(r.message); done(); },
  });
}
