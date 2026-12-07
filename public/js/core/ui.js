/**
 * core/ui.js - reusable UI helpers: formatting, toasts, modals, forms, tables, animations.
 * Every page uses these so the pages themselves stay short.
 */

// ---------------- formatting ----------------
export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtDate = (d) => (d ? new Date(String(d).replace(' ', 'T')).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (d) => (d ? new Date(String(d).replace(' ', 'T')).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const initials = (name = '') => name.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.|Prof\.)\s*/i, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const AV = ['bg-pine-100 text-pine-800', 'bg-marigold-100 text-marigold-700', 'bg-sky-100 text-sky-700', 'bg-violet-100 text-violet-700', 'bg-rose-100 text-rose-700', 'bg-emerald-100 text-emerald-700'];
export const avatar = (name, size = 'h-9 w-9 text-xs') => {
  const i = [...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length;
  return `<span class="inline-flex ${size} shrink-0 items-center justify-center rounded-xl font-bold ${AV[i]}">${esc(initials(name))}</span>`;
};
export const timeAgo = (d) => {
  const s = (Date.now() - new Date(String(d).replace(' ', 'T'))) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  if (s < 86400 * 30) return Math.floor(s / 86400) + ' d ago';
  return fmtDate(d);
};
export const pctBadge = (p) => (p === null || p === undefined ? '<span class="badge-gray">—</span>' : p < 75 ? `<span class="badge-red">${p}%</span>` : p < 85 ? `<span class="badge-amber">${p}%</span>` : `<span class="badge-green">${p}%</span>`);
export const statusBadge = (s) => ({ Approved: 'badge-green', Success: 'badge-green', Pass: 'badge-green', Paid: 'badge-green', Pending: 'badge-amber', Partial: 'badge-amber', Incomplete: 'badge-gray', Rejected: 'badge-red', Failed: 'badge-red', Unpaid: 'badge-red' }[s] || (String(s).startsWith('Reappear') ? 'badge-red' : 'badge-gray'));

export const icons = () => window.lucide && lucide.createIcons();

// ---------------- toast notifications ----------------
export function toast(message, type = 'success') {
  const root = document.getElementById('toastRoot');
  const color = { success: 'text-pine-600 bg-pine-50 dark:bg-pine-900/40', error: 'text-coral-600 bg-coral-50 dark:bg-coral-500/15', info: 'text-sky-600 bg-sky-50 dark:bg-sky-500/15' }[type];
  const icon = { success: 'check-circle-2', error: 'alert-circle', info: 'info' }[type];
  const el = document.createElement('div');
  el.className = 'pointer-events-auto card flex items-start gap-3 p-3.5 pr-4';
  el.innerHTML = `<span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${color}"><i data-lucide="${icon}" class="h-4 w-4"></i></span><p class="pt-1 text-sm font-medium">${esc(message)}</p>`;
  root.appendChild(el);
  icons();
  gsap.from(el, { x: 40, opacity: 0, duration: 0.4, ease: 'power3.out' });
  setTimeout(() => gsap.to(el, { x: 40, opacity: 0, duration: 0.3, onComplete: () => el.remove() }), 3600);
}

// ---------------- modal ----------------
export function modal({ title, body = '', size = 'max-w-lg', footer = '' }) {
  const root = document.getElementById('modalRoot');
  const wrap = document.createElement('div');
  wrap.className = 'fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6';
  wrap.innerHTML = `<div class="m-overlay absolute inset-0 bg-night/50 backdrop-blur-sm"></div>
    <div class="m-panel relative flex max-h-[92vh] w-full ${size} flex-col rounded-t-2xl sm:rounded-2xl card shadow-lift">
      <div class="flex items-center justify-between border-b border-paper-200 px-6 py-4 dark:border-night-600">
        <h3 class="text-base font-bold text-slate-900 dark:text-white">${title}</h3>
        <button class="m-close icon-btn" aria-label="Close"><i data-lucide="x"></i></button>
      </div>
      <div class="m-body overflow-y-auto px-6 py-5">${body}</div>
      ${footer ? `<div class="m-foot flex justify-end gap-2 border-t border-paper-200 px-6 py-4 dark:border-night-600">${footer}</div>` : ''}
    </div>`;
  root.appendChild(wrap);
  icons();
  gsap.from(wrap.querySelector('.m-overlay'), { opacity: 0, duration: 0.25 });
  gsap.from(wrap.querySelector('.m-panel'), { y: 30, opacity: 0, scale: 0.98, duration: 0.35, ease: 'power3.out' });
  const close = () => gsap.to(wrap, { opacity: 0, duration: 0.2, onComplete: () => wrap.remove() });
  wrap.querySelector('.m-close').onclick = close;
  wrap.querySelector('.m-overlay').onclick = close;
  const onKey = (e) => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } };
  document.addEventListener('keydown', onKey);
  return { el: wrap, body: wrap.querySelector('.m-body'), close };
}

export function confirmDialog(message, { okText = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    const m = modal({
      title: 'Please confirm', size: 'max-w-md',
      body: `<div class="flex gap-4"><span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${danger ? 'bg-coral-50 text-coral-500 dark:bg-coral-500/15' : 'bg-pine-50 text-pine-600'}"><i data-lucide="${danger ? 'trash-2' : 'help-circle'}" class="h-5 w-5"></i></span><p class="pt-2 text-sm">${message}</p></div>`,
      footer: `<button class="btn-ghost" data-no>Cancel</button><button class="${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${okText}</button>`,
    });
    icons();
    m.el.querySelector('[data-no]').onclick = () => { m.close(); resolve(false); };
    m.el.querySelector('[data-yes]').onclick = () => { m.close(); resolve(true); };
  });
}

// ---------------- form builder ----------------
/**
 * fields: [{ name, label, type: text|email|number|date|select|textarea|password|time|checkbox, options:[{value,label}], required, col: 1|2, placeholder }]
 */
export function formHTML(fields, values = {}) {
  return `<form class="grid grid-cols-1 gap-4 sm:grid-cols-2" novalidate>${fields.map((f) => {
    const v = values[f.name] ?? f.default ?? '';
    const span = f.col === 2 || f.type === 'textarea' ? 'sm:col-span-2' : '';
    const req = f.required ? '<span class="text-coral-500">*</span>' : '';
    let input;
    if (f.type === 'select') {
      input = `<select name="${f.name}" class="input" ${f.required ? 'required' : ''}>${f.placeholder !== false ? `<option value="">${f.placeholder || 'Select...'}</option>` : ''}${(f.options || []).map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      input = `<textarea name="${f.name}" rows="${f.rows || 4}" class="input" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    } else if (f.type === 'checkbox') {
      return `<label class="flex items-center gap-2.5 text-sm font-medium ${span}"><input type="checkbox" name="${f.name}" class="h-4 w-4 rounded accent-pine-600" ${v ? 'checked' : ''}/> ${f.label}</label>`;
    } else {
      input = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" class="input" placeholder="${esc(f.placeholder || '')}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''}/>`;
    }
    return `<div class="${span}"><label class="label">${f.label} ${req}</label>${input}${f.help ? `<p class="mt-1 text-[11px] muted">${f.help}</p>` : ''}</div>`;
  }).join('')}</form>`;
}

export function readForm(form) {
  const out = {};
  form.querySelectorAll('[name]').forEach((el) => { out[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
  return out;
}

/** Opens a modal with a form; onSubmit(values) should return a promise. */
export function formModal({ title, fields, values, onSubmit, submitText = 'Save', size = 'max-w-2xl' }) {
  const m = modal({ title, size, body: formHTML(fields, values), footer: `<button class="btn-ghost" data-cancel>Cancel</button><button class="btn-primary" data-submit><i data-lucide="check"></i>${submitText}</button>` });
  icons();
  const form = m.body.querySelector('form');
  const btn = m.el.querySelector('[data-submit]');
  m.el.querySelector('[data-cancel]').onclick = m.close;
  const submit = async () => {
    const vals = readForm(form);
    const missing = fields.filter((f) => f.required && !vals[f.name]);
    form.querySelectorAll('.input').forEach((i) => i.classList.remove('!border-coral-400'));
    if (missing.length) {
      missing.forEach((f) => form.querySelector(`[name="${f.name}"]`)?.classList.add('!border-coral-400'));
      return toast(`Please fill: ${missing.map((f) => f.label).join(', ')}`, 'error');
    }
    btn.disabled = true;
    try { await onSubmit(vals); m.close(); } catch (e) { toast(e.message, 'error'); } finally { btn.disabled = false; }
  };
  btn.onclick = submit;
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  return m;
}

// ---------------- tables ----------------
/** columns: [{ label, key, render(row), class }] */
export function tableHTML(columns, rows, { empty = 'No records found', emptyIcon = 'inbox' } = {}) {
  if (!rows.length) return emptyState(empty, emptyIcon);
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${columns.map((c) => `<th class="${c.class || ''}">${c.label}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr data-i="${i}">${columns.map((c) => `<td class="${c.class || ''}">${c.render ? c.render(r, i) : esc(r[c.key] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export const emptyState = (text, icon = 'inbox') => `<div class="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
  <span class="flex h-14 w-14 items-center justify-center rounded-2xl bg-paper-200 text-slate-400 dark:bg-night-700"><i data-lucide="${icon}" class="h-6 w-6"></i></span>
  <p class="text-sm muted">${text}</p></div>`;

export const skeleton = (rows = 4) => `<div class="space-y-3 p-6">${Array.from({ length: rows }, () => '<div class="skeleton h-10"></div>').join('')}</div>`;

/** Page header used at the top of every module. */
export const pageHeader = (title, subtitle, actions = '') => `
  <div class="page-head mb-6 flex flex-wrap items-end justify-between gap-4">
    <div><h2 class="font-display text-[1.9rem] font-semibold leading-tight tracking-tight text-slate-900 dark:text-white">${title}</h2>
    ${subtitle ? `<p class="mt-1 text-sm muted">${subtitle}</p>` : ''}</div>
    <div class="flex flex-wrap items-center gap-2">${actions}</div>
  </div>`;

/** A KPI tile with icon, animated number and caption. */
export const kpi = ({ label, value, icon, tone = 'pine', caption = '', prefix = '', suffix = '', decimals = 0 }) => {
  const tones = {
    pine: 'bg-pine-50 text-pine-700 dark:bg-pine-900/40 dark:text-pine-200',
    marigold: 'bg-marigold-50 text-marigold-600 dark:bg-marigold-700/20 dark:text-marigold-300',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
    coral: 'bg-coral-50 text-coral-500 dark:bg-coral-500/15 dark:text-coral-400',
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  };
  return `<div class="card card-pad hover-lift reveal">
    <div class="flex items-start justify-between"><p class="eyebrow">${label}</p><span class="kpi-icon ${tones[tone]}"><i data-lucide="${icon}"></i></span></div>
    <p class="stat-num mt-3" data-countup="${value}" data-prefix="${prefix}" data-suffix="${suffix}" data-decimals="${decimals}">${prefix}0${suffix}</p>
    <p class="mt-2 text-xs muted">${caption}</p></div>`;
};

// ---------------- animations ----------------
export function countUp(root = document) {
  root.querySelectorAll('[data-countup]').forEach((el) => {
    const target = Number(el.dataset.countup) || 0;
    const dec = Number(el.dataset.decimals) || 0;
    const pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
    const fmt = (v) => pre + (pre === '₹' ? Math.round(v).toLocaleString('en-IN') : v.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec })) + suf;
    const o = { v: 0 };
    gsap.to(o, { v: target, duration: 1.4, ease: 'power2.out', onUpdate: () => (el.textContent = fmt(o.v)), onComplete: () => (el.textContent = fmt(target)) });
  });
}

export function reveal(root = document) {
  const els = root.querySelectorAll('.reveal');
  if (els.length) gsap.from(els, { y: 18, opacity: 0, duration: 0.6, stagger: 0.06, ease: 'power3.out', clearProps: 'transform,opacity' });
}

/** Debounce for search inputs */
export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/** Download helper for CSV exports */
export const download = (url) => { const a = document.createElement('a'); a.href = url; a.click(); };

// ---------------- chart theme ----------------
export function chartTheme() {
  const dark = document.documentElement.classList.contains('dark');
  Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = dark ? '#94a3b8' : '#64748b';
  Chart.defaults.borderColor = dark ? 'rgba(255,255,255,.06)' : 'rgba(15,59,54,.07)';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.tooltip.backgroundColor = '#062320';
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
  return { dark, pine: '#1E8A79', pineDark: '#125A50', marigold: '#F9AE25', coral: '#E5484D', sky: '#2F8FD8', violet: '#8B5CF6', palette: ['#125A50', '#F9AE25', '#2F8FD8', '#E5484D', '#8B5CF6', '#3AA593'] };
}

const charts = [];
export function makeChart(canvas, config) {
  const c = new Chart(canvas, config);
  charts.push(c);
  return c;
}
export function destroyCharts() { while (charts.length) charts.pop().destroy(); }

export const semesterOptions = (n = 6) => Array.from({ length: n }, (_, i) => ({ value: i + 1, label: `Semester ${i + 1}` }));
