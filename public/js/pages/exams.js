/**
 * pages/exams.js
 *  - Admin: create exams, view class results, publish, print marksheets
 *  - Teacher: enter internal (30) + external (70) marks for own subjects
 *  - Student: published results with grades, SGPA and marksheet
 */
import { api } from '../core/api.js';
import { state, getCourses, courseOptions } from '../core/state.js';
import { pageHeader, tableHTML, formModal, confirmDialog, toast, esc, avatar, icons, fmtDate, semesterOptions, statusBadge, kpi, countUp, reveal, chartTheme, makeChart, emptyState, skeleton, download } from '../core/ui.js';

// same 10-point scale as utils/grading.js (used for live preview while typing)
const SCALE = [[90, 'O', 10], [80, 'A+', 9], [70, 'A', 8], [60, 'B+', 7], [50, 'B', 6], [45, 'C', 5], [40, 'P', 4], [0, 'F', 0]];
const grade = (t) => SCALE.find(([m]) => t >= m);
const openMarksheet = (examId, sid) => window.open(`/print/marksheet/${examId}/${sid}`, '_blank');

export default {
  async render(view, params) {
    if (state.user.role === 'student') return studentResults(view);
    if (params[0] === 'marks') return marksEntry(view, Number(params[1]));
    if (params[0] === 'results') return classResults(view, Number(params[1]));
    return examList(view);
  },
};

async function examList(view) {
  const isAdmin = state.user.role === 'admin';
  const courses = await getCourses();
  const fields = [
    { name: 'name', label: 'Exam name', required: true, placeholder: 'End Semester Examination', col: 2 },
    { name: 'course_id', label: 'Course', type: 'select', required: true, options: courseOptions(courses) },
    { name: 'semester', label: 'Semester', type: 'select', required: true, options: semesterOptions(6) },
    { name: 'session', label: 'Session', required: true, placeholder: `Odd Sem ${new Date().getFullYear()}` },
    { name: 'start_date', label: 'Start date', type: 'date' },
  ];
  const rows = (await api('/exams')).data;
  view.innerHTML = `${pageHeader(isAdmin ? 'Exams & Results' : 'Marks Entry', isAdmin ? 'Create exams, check class results and publish them to students.' : 'Enter internal and external marks for the subjects you teach.',
    isAdmin ? `<button id="exp" class="btn-ghost"><i data-lucide="download"></i>Marks register</button><button id="add" class="btn-primary"><i data-lucide="plus"></i>New exam</button>` : '')}
    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">${rows.length ? rows.map((e) => `
      <article class="card card-pad reveal hover-lift flex flex-col">
        <div class="flex items-start justify-between gap-2"><span class="badge-green">${esc(e.course_code)} · Sem ${e.semester}</span>${e.is_published ? '<span class="badge-green"><i data-lucide="globe" class="h-3 w-3"></i>Published</span>' : '<span class="badge-amber"><i data-lucide="eye-off" class="h-3 w-3"></i>Draft</span>'}</div>
        <h3 class="mt-3 font-display text-xl font-semibold leading-snug">${esc(e.name)}</h3>
        <p class="text-sm muted">${esc(e.session)} · ${fmtDate(e.start_date)}</p>
        <p class="mt-3 text-xs muted"><i data-lucide="users-round" class="inline h-3.5 w-3.5"></i> Marks entered for ${e.students_with_marks} students</p>
        <div class="mt-auto flex flex-wrap gap-2 pt-5">
          <a href="#/exams/marks/${e.id}" class="btn-ghost btn-sm"><i data-lucide="file-pen-line"></i>Enter marks</a>
          <a href="#/exams/results/${e.id}" class="btn-ghost btn-sm"><i data-lucide="bar-chart-3"></i>Results</a>
          ${isAdmin ? `<button class="btn-sm ${e.is_published ? 'btn-ghost' : 'btn-primary'}" data-pub="${e.id}" data-v="${e.is_published ? 0 : 1}"><i data-lucide="${e.is_published ? 'eye-off' : 'send'}"></i>${e.is_published ? 'Unpublish' : 'Publish'}</button>
          <button class="icon-btn ml-auto" data-edit="${e.id}"><i data-lucide="pencil"></i></button><button class="icon-btn hover:!text-coral-500" data-del="${e.id}"><i data-lucide="trash-2"></i></button>` : ''}
        </div></article>`).join('') : `<div class="card md:col-span-3">${emptyState('No exams yet', 'file-x')}</div>`}</div>`;
  icons(); reveal(view);
  if (!isAdmin) return;
  document.getElementById('exp').onclick = () => download('/api/reports/results.csv');
  document.getElementById('add').onclick = () => formModal({ title: 'New exam', fields, onSubmit: async (v) => { await api('/exams', { method: 'POST', body: v }); toast('Exam created'); examList(view); } });
  view.querySelectorAll('[data-pub]').forEach((b) => (b.onclick = async () => { const r = await api(`/exams/${b.dataset.pub}/publish`, { method: 'POST', body: { publish: b.dataset.v === '1' } }); toast(r.message); examList(view); }));
  view.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => { const e = rows.find((x) => x.id === Number(b.dataset.edit)); formModal({ title: 'Edit exam', fields, values: e, onSubmit: async (v) => { await api('/exams/' + e.id, { method: 'PUT', body: v }); toast('Exam updated'); examList(view); } }); }));
  view.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => { if (await confirmDialog('Delete this exam and all its marks?')) { await api('/exams/' + b.dataset.del, { method: 'DELETE' }); toast('Exam deleted'); examList(view); } }));
}

async function marksEntry(view, examId) {
  const { exam, data: subjects } = await api(`/exams/${examId}/subjects`);
  if (!subjects.length) { view.innerHTML = pageHeader(esc(exam.name), '') + `<div class="card">${emptyState('You do not teach any subject in this exam.', 'book-x')}</div>`; icons(); return; }
  let sid = subjects.find((s) => s.entered === 0)?.id || subjects[0].id;
  view.innerHTML = `${pageHeader('Enter marks', `${esc(exam.name)} · ${esc(exam.course_code)} Semester ${exam.semester} · ${esc(exam.session)}`, `<a href="#/exams" class="btn-ghost"><i data-lucide="arrow-left"></i>Back</a>`)}
    ${exam.is_published ? '<div class="mb-4 rounded-xl2 border border-marigold-200 bg-marigold-50 p-4 text-sm text-marigold-700 dark:border-marigold-700/40 dark:bg-marigold-700/10 dark:text-marigold-300">This result is published. Only the admin can change marks now.</div>' : ''}
    <div class="mb-4 flex flex-wrap gap-2">${subjects.map((s) => `<button class="sub-chip btn-ghost btn-sm" data-id="${s.id}"><span class="font-mono">${esc(s.code)}</span>${s.entered ? `<span class="badge-green">${s.entered}</span>` : '<span class="badge-amber">pending</span>'}</button>`).join('')}</div>
    <div class="card"><div class="flex flex-wrap items-center justify-between gap-3 border-b border-paper-200 p-4 dark:border-night-700"><div><h3 id="subTitle" class="card-title"></h3><p class="text-xs muted">Internal out of 30 · External out of 70 · Total out of 100</p></div>
      <button id="saveMarks" class="btn-primary"><i data-lucide="save"></i>Save marks</button></div><div id="sheet">${skeleton(8)}</div></div>`;
  icons();
  const load = async () => {
    view.querySelectorAll('.sub-chip').forEach((c) => c.classList.toggle('!border-pine-500', Number(c.dataset.id) === sid));
    const res = await api(`/exams/${examId}/sheet?subject_id=${sid}`);
    document.getElementById('subTitle').textContent = `${res.subject.code} — ${res.subject.name}`;
    document.getElementById('sheet').innerHTML = tableHTML([
      { label: '#', render: (r, i) => `<span class="font-mono text-xs muted">${i + 1}</span>` },
      { label: 'Student', render: (r) => `<div class="flex items-center gap-3">${avatar(r.name, 'h-8 w-8 text-[11px]')}<div><p class="font-semibold">${esc(r.name)}</p><p class="font-mono text-[11px] muted">${esc(r.enrollment_no)}</p></div></div>` },
      { label: 'Internal (30)', render: (r) => `<input data-sid="${r.id}" data-k="internal_marks" type="number" min="0" max="30" step="0.5" value="${r.internal_marks ?? ''}" class="input w-24 text-center font-semibold"/>` },
      { label: 'External (70)', render: (r) => `<input data-sid="${r.id}" data-k="external_marks" type="number" min="0" max="70" step="0.5" value="${r.external_marks ?? ''}" class="input w-24 text-center font-semibold"/>` },
      { label: 'Total', render: (r) => `<span class="tot font-display text-lg font-semibold" data-sid="${r.id}">—</span>` },
      { label: 'Grade', render: (r) => `<span class="grd badge-gray" data-sid="${r.id}">—</span>` },
    ], res.students, { empty: 'No students found for this exam' });
    const refresh = (id) => {
      const i = view.querySelector(`input[data-sid="${id}"][data-k=internal_marks]`), e = view.querySelector(`input[data-sid="${id}"][data-k=external_marks]`);
      const bad = (Number(i.value) > 30 || Number(i.value) < 0) || (Number(e.value) > 70 || Number(e.value) < 0);
      i.classList.toggle('!border-coral-500', Number(i.value) > 30); e.classList.toggle('!border-coral-500', Number(e.value) > 70);
      const t = i.value === '' || e.value === '' ? null : Number(i.value) + Number(e.value);
      view.querySelector(`.tot[data-sid="${id}"]`).textContent = t === null || bad ? '—' : t;
      const g = view.querySelector(`.grd[data-sid="${id}"]`);
      if (t === null || bad) { g.className = 'grd badge-gray'; g.textContent = '—'; } else { const [, gr] = grade(t); g.textContent = gr; g.className = `grd ${gr === 'F' ? 'badge-red' : gr.startsWith('O') || gr.startsWith('A') ? 'badge-green' : 'badge-amber'}`; }
    };
    res.students.forEach((s) => refresh(s.id));
    view.querySelectorAll('#sheet input').forEach((inp) => (inp.oninput = () => refresh(inp.dataset.sid)));
    gsap.from('#sheet tbody tr', { opacity: 0, y: 6, stagger: 0.02, duration: 0.3 });
  };
  view.querySelectorAll('.sub-chip').forEach((c) => (c.onclick = () => { sid = Number(c.dataset.id); load(); }));
  document.getElementById('saveMarks').onclick = async () => {
    const records = {};
    view.querySelectorAll('#sheet input').forEach((i) => { (records[i.dataset.sid] ||= { student_id: Number(i.dataset.sid) })[i.dataset.k] = i.value; });
    try { const r = await api(`/exams/${examId}/marks`, { method: 'POST', body: { subject_id: sid, records: Object.values(records) } }); toast(r.message); } catch (e) { toast(e.message, 'error'); }
  };
  load();
}

async function classResults(view, examId) {
  const r = await api(`/exams/${examId}/results`);
  const t = chartTheme();
  view.innerHTML = `${pageHeader(`${esc(r.exam.name)}`, `${esc(r.exam.course_name)} · Semester ${r.exam.semester} · ${esc(r.exam.session)} · ${r.total_subjects} subjects`, `<a href="#/exams" class="btn-ghost"><i data-lucide="arrow-left"></i>Back</a>${r.exam.is_published ? '<span class="badge-green">Published</span>' : '<span class="badge-amber">Draft</span>'}`)}
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      ${kpi({ label: 'Appeared (complete)', value: r.stats.appeared, icon: 'users-round', caption: `${r.data.length} students in list` })}
      ${kpi({ label: 'Pass percentage', value: r.stats.pass_percentage, suffix: '%', decimals: 1, icon: 'badge-check', tone: 'sky', caption: `${r.stats.passed} passed` })}
      ${kpi({ label: 'Average SGPA', value: r.stats.average_sgpa, decimals: 2, icon: 'gauge', tone: 'marigold', caption: 'on a 10-point scale' })}
      <div class="card card-pad reveal relative overflow-hidden"><div class="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-marigold-200/60 blur-2xl"></div><p class="eyebrow">Topper</p>
        ${r.stats.topper ? `<div class="mt-3 flex items-center gap-3">${avatar(r.stats.topper.name, 'h-11 w-11')}<div><p class="font-semibold">${esc(r.stats.topper.name)}</p><p class="text-xs muted">SGPA <b class="text-pine-700 dark:text-pine-300">${r.stats.topper.sgpa}</b> · ${r.stats.topper.percentage}%</p></div></div>` : '<p class="mt-3 text-sm muted">—</p>'}</div>
    </div>
    <div class="mt-4 grid gap-4 xl:grid-cols-3">
      <div class="card xl:col-span-2">${tableHTML([
        { label: 'Student', render: (s) => `<div class="flex items-center gap-3">${avatar(s.name, 'h-8 w-8 text-[11px]')}<div><p class="font-semibold">${esc(s.name)}</p><p class="font-mono text-[11px] muted">${esc(s.enrollment_no)}</p></div></div>` },
        { label: 'Subjects', render: (s) => `${s.subjects_entered}/${r.total_subjects}` },
        { label: 'Marks', render: (s) => `${s.total}/${s.max_marks}` },
        { label: '%', key: 'percentage' },
        { label: 'SGPA', render: (s) => `<b class="font-display text-base">${s.sgpa.toFixed(2)}</b>` },
        { label: 'Result', render: (s) => `<span class="${statusBadge(s.status)}">${esc(s.status)}</span>` },
        { label: '', class: 'text-right', render: (s) => `<button class="btn-ghost btn-sm" data-ms="${s.id}"><i data-lucide="printer"></i>Marksheet</button>` },
      ], r.data)}</div>
      <div class="card card-pad self-start"><h3 class="card-title">Grade distribution</h3><p class="text-xs muted">All subject grades in this exam</p><div class="mt-4 h-72"><canvas id="gd"></canvas></div></div>
    </div>`;
  icons(); countUp(view); reveal(view);
  view.querySelectorAll('[data-ms]').forEach((b) => (b.onclick = () => openMarksheet(examId, b.dataset.ms)));
  const g = r.stats.grade_distribution;
  makeChart(document.getElementById('gd'), { type: 'bar', data: { labels: Object.keys(g), datasets: [{ data: Object.values(g), backgroundColor: Object.keys(g).map((k) => (k === 'F' ? t.coral : ['O', 'A+'].includes(k) ? t.pineDark : k === 'A' ? t.pine : t.marigold)), borderRadius: 8 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } } } } });
}

async function studentResults(view) {
  const { data } = await api('/exams/my-results');
  const t = chartTheme();
  view.innerHTML = `${pageHeader('My Results', 'Published results with grades, SGPA and printable marksheets.')}
    ${data.length > 0 ? `<div class="grid gap-4 xl:grid-cols-3"><div class="space-y-4 xl:col-span-2">${data.map((r) => `
      <article class="card reveal overflow-hidden">
        <div class="relative flex flex-wrap items-center gap-6 bg-pine-900 p-6 text-white dark:bg-pine-950"><div class="absolute inset-0 bg-grid opacity-20"></div>
          <div class="relative"><p class="text-xs uppercase tracking-widest text-pine-200/70">${esc(r.exam.session)} · Semester ${r.exam.semester}</p><h3 class="mt-1 font-display text-2xl font-semibold">${esc(r.exam.name)}</h3></div>
          <div class="relative ml-auto flex gap-6 text-center"><div><p class="font-display text-4xl font-semibold text-marigold-300" data-countup="${r.sgpa}" data-decimals="2">0</p><p class="text-[11px] uppercase tracking-widest text-pine-200/70">SGPA</p></div>
            <div><p class="font-display text-4xl font-semibold">${r.percentage}%</p><p class="text-[11px] uppercase tracking-widest text-pine-200/70">${r.total}/${r.max_marks}</p></div></div></div>
        ${tableHTML([
          { label: 'Code', render: (s) => `<span class="font-mono text-xs">${esc(s.code)}</span>` },
          { label: 'Subject', render: (s) => esc(s.name) },
          { label: 'Credits', key: 'credits' },
          { label: 'Int.', key: 'internal_marks' },
          { label: 'Ext.', key: 'external_marks' },
          { label: 'Total', render: (s) => `<b>${s.total}</b>` },
          { label: 'Grade', render: (s) => `<span class="${s.grade === 'F' ? 'badge-red' : 'badge-green'}">${s.grade}</span>` },
        ], r.subjects)}
        <div class="flex items-center justify-between p-4"><span class="${statusBadge(r.status)}">${esc(r.status)}</span><button class="btn-primary btn-sm" data-ms="${r.exam.id}"><i data-lucide="printer"></i>Print marksheet</button></div>
      </article>`).join('')}</div>
      <div class="space-y-4"><div class="card card-pad"><h3 class="card-title">SGPA trend</h3><div class="mt-4 h-56"><canvas id="tr"></canvas></div></div>
        <div class="card card-pad"><h3 class="card-title">Grading scale</h3><ul class="mt-3 grid grid-cols-2 gap-2 text-sm">${SCALE.map(([m, g, p]) => `<li class="flex justify-between rounded-lg bg-paper-100 px-3 py-1.5 dark:bg-night-700"><b>${g}</b><span class="muted">${m}+ → ${p}</span></li>`).join('')}</ul></div></div></div>`
    : `<div class="card">${emptyState('No result has been published for you yet.', 'award')}</div>`}`;
  icons(); countUp(view); reveal(view);
  view.querySelectorAll('[data-ms]').forEach((b) => (b.onclick = () => openMarksheet(b.dataset.ms, state.user.student_id)));
  if (data.length) {
    const ordered = [...data].reverse();
    makeChart(document.getElementById('tr'), { type: 'line', data: { labels: ordered.map((r) => `Sem ${r.exam.semester}`), datasets: [{ data: ordered.map((r) => r.sgpa), borderColor: t.marigold, backgroundColor: t.marigold, tension: 0.3, pointRadius: 6 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 10 } } } });
  }
}
