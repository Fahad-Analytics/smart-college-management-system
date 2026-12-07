/**
 * pages/attendance.js
 *  - Teacher/Admin: mark attendance subject-wise for a date (P / A / L)
 *  - Admin: overview by class and low-attendance list (< 75%)
 *  - Student: own percentage per subject, alerts and weekly trend
 */
import { api, qs } from '../core/api.js';
import { state, getCourses } from '../core/state.js';
import { pageHeader, tableHTML, toast, esc, avatar, icons, pctBadge, today, fmtDate, chartTheme, makeChart, reveal, countUp, semesterOptions, download, emptyState, skeleton } from '../core/ui.js';

export default {
  async render(view, params) {
    if (state.user.role === 'student') return studentView(view);
    if (state.user.role === 'teacher') return markView(view, params[0]);
    // admin: tabs
    const tab = params[0] && isNaN(params[0]) ? params[0] : 'overview';
    view.innerHTML = `${pageHeader('Attendance', 'Subject-wise attendance of every class. Students below 75% are flagged automatically.', `<button id="exp" class="btn-ghost"><i data-lucide="download"></i>Export CSV</button>`)}
      <div class="tabs mb-5"><a href="#/attendance/overview" class="tab ${tab === 'overview' ? 'active' : ''}">Overview</a><a href="#/attendance/low" class="tab ${tab === 'low' ? 'active' : ''}">Low attendance</a><a href="#/attendance/mark" class="tab ${tab === 'mark' ? 'active' : ''}">Mark attendance</a></div>
      <div id="tabBody"></div>`;
    icons();
    document.getElementById('exp').onclick = () => download('/api/reports/attendance.csv');
    const body = document.getElementById('tabBody');
    if (tab === 'low') return lowView(body);
    if (tab === 'mark') return markView(body, null, true);
    return overview(body);
  },
};

// ---------------------------------------------------------------- admin overview
async function overview(el) {
  const courses = await getCourses();
  const f = { course_id: courses[0].id, semester: 5 };
  el.innerHTML = `<div class="grid gap-4 xl:grid-cols-3">
    <div class="card xl:col-span-2"><div class="flex flex-wrap items-center gap-3 border-b border-paper-200 p-4 dark:border-night-700">
      <h3 class="card-title mr-auto">Class register</h3>
      <select id="c" class="input w-auto">${courses.map((c) => `<option value="${c.id}">${c.code}</option>`).join('')}</select>
      <select id="s" class="input w-auto">${semesterOptions(6).map((o) => `<option value="${o.value}" ${o.value === 5 ? 'selected' : ''}>${o.label}</option>`).join('')}</select></div>
      <div id="tbl">${skeleton(6)}</div></div>
    <div class="space-y-4"><div class="card card-pad"><h3 class="card-title">Distribution</h3><p class="text-xs muted">Students by attendance band</p><div class="mt-4 h-56"><canvas id="band"></canvas></div></div>
      <div class="card card-pad"><h3 class="card-title">Daily trend</h3><div class="mt-3 h-40"><canvas id="trend"></canvas></div></div></div></div>`;
  const t = chartTheme();
  const daily = (await api('/attendance/daily?days=30')).data;
  makeChart(document.getElementById('trend'), { type: 'line', data: { labels: daily.map((d) => d.date.slice(5)), datasets: [{ data: daily.map((d) => d.pct), borderColor: t.pine, tension: 0.4, pointRadius: 0, fill: true, backgroundColor: 'rgba(30,138,121,.12)' }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: 60, max: 100 }, x: { ticks: { maxTicksLimit: 6 }, grid: { display: false } } } } });
  let band;
  const load = async () => {
    const res = await api('/attendance/summary' + qs(f));
    document.getElementById('tbl').innerHTML = tableHTML([
      { label: 'Student', render: (r) => `<div class="flex items-center gap-3">${avatar(r.name, 'h-8 w-8 text-[11px]')}<div><p class="font-semibold">${esc(r.name)}</p><p class="font-mono text-[11px] muted">${esc(r.enrollment_no)}</p></div></div>` },
      { label: 'Classes', render: (r) => `${r.attended} / ${r.total}` },
      { label: 'Progress', render: (r) => `<div class="h-2 w-40 rounded-full bg-paper-200 dark:bg-night-700"><div class="h-2 rounded-full ${r.is_low ? 'bg-coral-500' : 'bg-pine-500'}" style="width:${r.percentage}%"></div></div>` },
      { label: '%', render: (r) => pctBadge(r.percentage) },
      { label: 'Status', render: (r) => (r.is_low ? '<span class="badge-red"><i data-lucide="alert-triangle" class="h-3 w-3"></i>Short</span>' : '<span class="badge-green">Eligible</span>') },
    ], res.data, { empty: 'No attendance recorded for this class yet', emptyIcon: 'calendar-x' });
    icons();
    const bands = [0, 0, 0, 0];
    res.data.forEach((r) => bands[r.percentage < 65 ? 0 : r.percentage < 75 ? 1 : r.percentage < 85 ? 2 : 3]++);
    band?.destroy();
    band = makeChart(document.getElementById('band'), { type: 'doughnut', data: { labels: ['< 65%', '65–75%', '75–85%', '85%+'], datasets: [{ data: bands, backgroundColor: [t.coral, t.marigold, '#6FC4B4', t.pineDark], borderWidth: 0 }] }, options: { maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'bottom' } } } });
  };
  document.getElementById('c').onchange = (e) => { f.course_id = e.target.value; load(); };
  document.getElementById('s').onchange = (e) => { f.semester = e.target.value; load(); };
  load();
}

async function lowView(el) {
  const res = await api('/attendance/low');
  el.innerHTML = `<div class="mb-4 flex items-start gap-3 rounded-xl2 border border-coral-100 bg-coral-50 p-4 text-coral-600 dark:border-coral-500/30 dark:bg-coral-500/10 dark:text-coral-400"><i data-lucide="siren" class="mt-0.5 h-5 w-5"></i>
    <p class="text-sm"><b>${res.data.length} students</b> have overall attendance below ${res.threshold}% and may be detained from the end-semester examination. Contact their guardians.</p></div>
    <div class="card">${tableHTML([
      { label: 'Student', render: (r) => `<div class="flex items-center gap-3">${avatar(r.name, 'h-8 w-8 text-[11px]')}<div><p class="font-semibold">${esc(r.name)}</p><p class="text-[11px] muted">${esc(r.email)}</p></div></div>` },
      { label: 'Enrollment', render: (r) => `<span class="font-mono text-xs">${esc(r.enrollment_no)}</span>` },
      { label: 'Class', render: (r) => `${esc(r.course_code)} · Sem ${r.semester}` },
      { label: 'Classes held', key: 'total' },
      { label: 'Attendance', render: (r) => pctBadge(r.percentage) },
      { label: 'Guardian mobile', render: (r) => `<a class="font-mono text-xs text-pine-700 hover:underline dark:text-pine-300" href="tel:${esc(r.guardian_phone)}">${esc(r.guardian_phone || '—')}</a>` },
    ], res.data, { empty: 'Great! No student is below 75%.', emptyIcon: 'party-popper' })}</div>`;
  icons();
}

// ---------------------------------------------------------------- marking (teacher / admin)
async function markView(view, subjectId, embedded = false) {
  const subjects = (await api('/subjects' + (state.user.role === 'teacher' ? '?mine=1' : ''))).data.filter((s) => s.student_count > 0); // only classes that have students
  if (!subjects.length) { view.innerHTML = emptyState('No subjects are assigned to you yet.', 'book-x'); icons(); return; }
  let sid = Number(subjectId) || subjects[0].id;
  let date = today();
  view.innerHTML = `${embedded ? '' : pageHeader('Mark Attendance', 'Choose a subject and date, tap P / A / L for each student and save.')}
    <div class="grid gap-4 xl:grid-cols-[1fr_300px]">
      <div class="card">
        <div class="flex flex-wrap items-end gap-3 border-b border-paper-200 p-4 dark:border-night-700">
          <div class="min-w-[260px] flex-1"><label class="label">Subject</label><select id="sub" class="input">${subjects.map((s) => `<option value="${s.id}" ${s.id === sid ? 'selected' : ''}>${esc(s.code)} — ${esc(s.name)} (${esc(s.course_code)} Sem ${s.semester})</option>`).join('')}</select></div>
          <div><label class="label">Date</label><input id="date" type="date" class="input" value="${date}" max="${today()}"/></div>
          <button id="allP" class="btn-ghost"><i data-lucide="check-check"></i>All present</button>
        </div>
        <div id="sheet">${skeleton(8)}</div>
      </div>
      <aside class="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <div class="card card-pad"><p class="eyebrow">Today's count</p>
          <div class="mt-3 grid grid-cols-3 gap-2 text-center">
            <div class="rounded-xl bg-pine-50 p-3 dark:bg-pine-900/40"><p id="cP" class="text-2xl font-bold text-pine-700 dark:text-pine-200">0</p><p class="text-[11px] muted">Present</p></div>
            <div class="rounded-xl bg-coral-50 p-3 dark:bg-coral-500/10"><p id="cA" class="text-2xl font-bold text-coral-500">0</p><p class="text-[11px] muted">Absent</p></div>
            <div class="rounded-xl bg-marigold-50 p-3 dark:bg-marigold-700/15"><p id="cL" class="text-2xl font-bold text-marigold-600">0</p><p class="text-[11px] muted">Leave</p></div></div>
          <div class="mt-4 h-2 overflow-hidden rounded-full bg-paper-200 dark:bg-night-700"><div id="bar" class="h-2 rounded-full bg-pine-500 transition-all duration-500" style="width:0"></div></div>
          <p id="note" class="mt-3 text-xs muted"></p>
          <button id="save" class="btn-primary mt-4 w-full"><i data-lucide="save"></i>Save attendance</button>
        </div>
        <div class="card card-pad text-xs leading-relaxed muted"><p class="mb-1 font-semibold text-slate-700 dark:text-slate-200">Shortcut</p>Every student starts as <b>Present</b>. Tap <b>A</b> for absent or <b>L</b> for approved leave (leave counts towards attendance).</div>
      </aside>
    </div>`;
  icons();
  let rows = [];
  const status = {};
  const paintCounts = () => {
    const v = Object.values(status);
    const P = v.filter((x) => x === 'P').length, A = v.filter((x) => x === 'A').length, L = v.filter((x) => x === 'L').length;
    document.getElementById('cP').textContent = P; document.getElementById('cA').textContent = A; document.getElementById('cL').textContent = L;
    document.getElementById('bar').style.width = v.length ? ((P + L) / v.length) * 100 + '%' : 0;
  };
  const btnClass = (s, active) => {
    const on = { P: 'bg-pine-600 text-white ring-pine-600', A: 'bg-coral-500 text-white ring-coral-500', L: 'bg-marigold-400 text-pine-950 ring-marigold-400' }[s];
    return `att-btn ${active ? on : 'bg-white text-slate-400 ring-paper-300 hover:text-slate-700 dark:bg-night-700 dark:ring-night-600'}`;
  };
  const load = async () => {
    document.getElementById('sheet').innerHTML = skeleton(8);
    const res = await api('/attendance/sheet' + qs({ subject_id: sid, date }));
    rows = res.students;
    rows.forEach((r) => (status[r.student_id] = r.status || 'P'));
    Object.keys(status).forEach((k) => { if (!rows.find((r) => String(r.student_id) === k)) delete status[k]; });
    document.getElementById('note').innerHTML = res.already_marked ? `<span class="text-marigold-600">Already marked for ${fmtDate(date)}. Saving will update it.</span>` : `Not yet marked for ${fmtDate(date)}.`;
    document.getElementById('sheet').innerHTML = rows.length ? `<ul class="divide-y divide-paper-200 dark:divide-night-700">${rows.map((r, i) => `
      <li class="att-row flex items-center gap-3 px-4 py-2.5" data-id="${r.student_id}">
        <span class="w-6 text-right font-mono text-xs muted">${i + 1}</span>${avatar(r.name, 'h-8 w-8 text-[11px]')}
        <div class="min-w-0 flex-1"><p class="truncate text-sm font-semibold">${esc(r.name)}</p><p class="font-mono text-[11px] muted">${esc(r.enrollment_no)}</p></div>
        <span class="hidden sm:block">${pctBadge(r.pct)}</span>
        <div class="flex gap-1.5">${['P', 'A', 'L'].map((s) => `<button class="${btnClass(s, status[r.student_id] === s)}" data-s="${s}">${s}</button>`).join('')}</div>
      </li>`).join('')}</ul>` : emptyState('No students in this class', 'users');
    icons(); paintCounts();
    gsap.from('.att-row', { opacity: 0, x: -8, duration: 0.3, stagger: 0.015 });
  };
  document.getElementById('sheet').addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    const li = b.closest('li');
    status[li.dataset.id] = b.dataset.s;
    li.querySelectorAll('[data-s]').forEach((x) => (x.className = btnClass(x.dataset.s, x.dataset.s === b.dataset.s)));
    gsap.fromTo(b, { scale: 0.8 }, { scale: 1, duration: 0.3, ease: 'back.out(3)' });
    paintCounts();
  });
  document.getElementById('allP').onclick = () => { rows.forEach((r) => (status[r.student_id] = 'P')); document.querySelectorAll('.att-row').forEach((li) => li.querySelectorAll('[data-s]').forEach((x) => (x.className = btnClass(x.dataset.s, x.dataset.s === 'P')))); paintCounts(); };
  document.getElementById('sub').onchange = (e) => { sid = Number(e.target.value); load(); };
  document.getElementById('date').onchange = (e) => { date = e.target.value; load(); };
  document.getElementById('save').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const r = await api('/attendance', { method: 'POST', body: { subject_id: sid, date, records: rows.map((x) => ({ student_id: x.student_id, status: status[x.student_id] })) } });
      toast(r.message); load();
    } catch (err) { toast(err.message, 'error'); } finally { btn.disabled = false; }
  };
  load();
}

// ---------------------------------------------------------------- student
async function studentView(view) {
  const d = await api('/attendance/my');
  const t = chartTheme();
  view.innerHTML = `${pageHeader('My Attendance', `Overall ${d.overall}% · ${d.attended} of ${d.total} lectures attended · minimum required ${d.threshold}%`)}
    ${d.is_low ? `<div class="reveal mb-4 flex gap-3 rounded-xl2 border border-coral-100 bg-coral-50 p-4 text-coral-600 dark:border-coral-500/30 dark:bg-coral-500/10 dark:text-coral-400"><i data-lucide="siren" class="h-5 w-5"></i><p class="text-sm"><b>Low attendance alert:</b> your overall attendance is below ${d.threshold}%.</p></div>` : ''}
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${d.subjects.map((s) => {
      const c = 2 * Math.PI * 30;
      return `<div class="card card-pad reveal hover-lift ${s.is_low ? 'ring-1 ring-coral-200 dark:ring-coral-500/30' : ''}">
        <div class="flex items-center gap-4">
          <div class="relative h-20 w-20 shrink-0"><svg viewBox="0 0 72 72" class="h-20 w-20 -rotate-90"><circle cx="36" cy="36" r="30" fill="none" class="stroke-paper-200 dark:stroke-night-700" stroke-width="7"/>
            <circle class="ring" data-p="${s.percentage}" cx="36" cy="36" r="30" fill="none" stroke="${s.is_low ? '#E5484D' : '#1E8A79'}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}"/></svg>
            <span class="absolute inset-0 flex items-center justify-center text-sm font-bold">${s.percentage}%</span></div>
          <div class="min-w-0"><p class="font-mono text-[11px] muted">${esc(s.code)}</p><p class="font-semibold leading-snug">${esc(s.name)}</p>
            <p class="mt-1 text-xs muted">P ${s.present} · L ${s.leave} · A ${s.absent} of ${s.total}</p></div></div>
        ${s.is_low ? `<p class="mt-4 rounded-lg bg-coral-50 px-3 py-2 text-xs font-medium text-coral-600 dark:bg-coral-500/10 dark:text-coral-400">Attend the next ${s.classes_needed} classes to reach 75%.</p>` : `<p class="mt-4 rounded-lg bg-pine-50 px-3 py-2 text-xs font-medium text-pine-700 dark:bg-pine-900/30 dark:text-pine-200">You are eligible. Keep it up!</p>`}
      </div>`;
    }).join('')}</div>
    <div class="mt-4 grid gap-4 xl:grid-cols-3">
      <div class="card card-pad xl:col-span-2"><h3 class="card-title">Weekly trend</h3><div class="mt-4 h-64"><canvas id="wk"></canvas></div></div>
      <div class="card"><h3 class="card-title px-6 pt-5">Recent lectures</h3><ul class="max-h-72 divide-y divide-paper-200 overflow-y-auto px-6 py-2 dark:divide-night-700">${d.recent.map((r) => `<li class="flex items-center justify-between py-2 text-sm"><span><span class="font-mono text-xs">${esc(r.code)}</span> <span class="muted">· ${fmtDate(r.date)}</span></span><span class="${r.status === 'P' ? 'badge-green' : r.status === 'L' ? 'badge-amber' : 'badge-red'}">${{ P: 'Present', A: 'Absent', L: 'Leave' }[r.status]}</span></li>`).join('')}</ul></div>
    </div>`;
  icons(); reveal(view);
  document.querySelectorAll('.ring').forEach((r) => { const c = 2 * Math.PI * 30; gsap.to(r, { strokeDashoffset: c * (1 - r.dataset.p / 100), duration: 1.4, ease: 'power3.out', delay: 0.2 }); });
  makeChart(document.getElementById('wk'), { type: 'line', data: { labels: d.weekly.map((w) => 'Wk of ' + w.from_date.slice(5)), datasets: [{ label: 'Attendance %', data: d.weekly.map((w) => w.pct), borderColor: t.pine, backgroundColor: 'rgba(30,138,121,.12)', fill: true, tension: 0.35, pointBackgroundColor: t.marigold, pointRadius: 4 }, { label: '75%', data: d.weekly.map(() => 75), borderColor: t.coral, borderDash: [5, 5], pointRadius: 0, borderWidth: 1.5 }] }, options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 100 } }, plugins: { legend: { position: 'bottom' } } } });
}
