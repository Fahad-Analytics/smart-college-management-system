/**
 * pages/dashboard.js - role based dashboards (admin / teacher / student)
 * Charts are drawn with Chart.js; numbers count up with GSAP.
 */
import { api } from '../core/api.js';
import { state } from '../core/state.js';
import { kpi, inr, esc, fmtDate, timeAgo, avatar, countUp, reveal, chartTheme, makeChart, pctBadge, statusBadge, emptyState } from '../core/ui.js';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const firstName = (n) => n.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s*/, '').split(' ')[0];
const longDate = () => new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthLabel = (m) => new Date(m + '-01').toLocaleDateString('en-IN', { month: 'short' });
const shortDay = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

/** Dark pine hero card used on all dashboards */
const hero = (inner) => `<section class="reveal relative overflow-hidden rounded-xl2 bg-pine-900 p-6 text-white shadow-lift sm:p-7 dark:bg-pine-950 noise">
  <div class="pointer-events-none absolute inset-0 bg-grid opacity-25"></div>
  <div class="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-marigold-400/25 blur-3xl"></div>
  <div class="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-pine-400/25 blur-3xl"></div>
  <div class="relative">${inner}</div></section>`;

const noticeList = (notices) => notices.length ? `<ul class="divide-y divide-paper-200 dark:divide-night-700">${notices.map((n) => `
  <li class="flex items-start gap-3 py-3"><span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${n.is_pinned ? 'bg-marigold-50 text-marigold-600 dark:bg-marigold-700/20' : 'bg-paper-200 text-slate-500 dark:bg-night-700'}"><i data-lucide="${n.is_pinned ? 'pin' : 'megaphone'}" class="h-4 w-4"></i></span>
  <div class="min-w-0"><a href="#/notices" class="line-clamp-1 text-sm font-semibold hover:text-pine-700 dark:hover:text-pine-300">${esc(n.title)}</a><p class="text-xs muted">${esc(n.category)} · ${timeAgo(n.created_at)}</p></div></li>`).join('')}</ul>` : emptyState('No notices yet', 'megaphone');

export default {
  async render(view) {
    const role = state.user.role;
    if (role === 'admin') return renderAdmin(view);
    if (role === 'teacher') return renderTeacher(view);
    return renderStudent(view);
  },
};

// =====================================================================
async function renderAdmin(view) {
  const d = await api('/dashboard/admin');
  const t = chartTheme();
  view.innerHTML = `
  <div class="grid gap-4 xl:grid-cols-4">
    <div class="xl:col-span-2">${hero(`
      <p class="text-sm text-pine-100/70">${longDate()}</p>
      <h2 class="mt-2 font-display text-3xl font-semibold sm:text-[2.2rem]">${greet()}, ${esc(firstName(state.user.name))}.</h2>
      <p class="mt-3 max-w-lg text-[15px] leading-relaxed text-pine-50/85"><b class="text-marigold-300">${d.attendance.low_count} students</b> are below 75% attendance and <b class="text-marigold-300">${inr(d.fee.pending)}</b> of this semester's fee is still pending.</p>
      <div class="mt-6 flex flex-wrap gap-2">
        <a href="#/students" class="btn bg-white text-pine-900 hover:bg-marigold-100"><i data-lucide="user-plus"></i>Add student</a>
        <a href="#/fees" class="btn bg-white/10 text-white hover:bg-white/20"><i data-lucide="indian-rupee"></i>Record payment</a>
        <a href="#/notices" class="btn bg-white/10 text-white hover:bg-white/20"><i data-lucide="megaphone"></i>Post notice</a>
      </div>`)}</div>
    ${kpi({ label: 'Total students', value: d.counts.students, icon: 'graduation-cap', caption: `${d.counts.courses} courses · ${d.counts.subjects} subjects` })}
    ${kpi({ label: 'Faculty members', value: d.counts.teachers, icon: 'presentation', tone: 'sky', caption: `${d.counts.pending_leaves} leave requests pending` })}
    ${kpi({ label: 'Fee collected', value: d.fee.collected, prefix: '₹', icon: 'wallet', tone: 'marigold', caption: `${inr(d.fee.this_month)} this month` })}
    ${kpi({ label: 'Pending dues', value: d.fee.pending, prefix: '₹', icon: 'receipt-indian-rupee', tone: 'coral', caption: `${d.fee.status.unpaid} unpaid · ${d.fee.status.partial} partial` })}
    ${kpi({ label: 'Attendance (30 days)', value: d.attendance.avg_30_days, suffix: '%', decimals: 1, icon: 'calendar-check-2', caption: `Last working day: ${d.attendance.last_day_pct}%` })}
    ${kpi({ label: 'Library books out', value: d.counts.books_issued, icon: 'library-big', tone: 'violet', caption: `${d.counts.books_overdue} overdue · ${d.counts.books} total copies` })}

    <div class="card card-pad reveal xl:col-span-3">
      <div class="flex items-center justify-between"><div><h3 class="card-title">Fee collection</h3><p class="text-xs muted">Monthly receipts, last 12 months</p></div><span class="badge-green"><i data-lucide="trending-up" class="h-3 w-3"></i>${inr(d.fee.collected)}</span></div>
      <div class="mt-4 h-72"><canvas id="feeChart"></canvas></div>
    </div>
    <div class="card card-pad reveal">
      <h3 class="card-title">Students by course</h3><p class="text-xs muted">Current enrolment</p>
      <div class="relative mx-auto mt-4 h-52 w-52"><canvas id="courseChart"></canvas>
        <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span class="stat-num text-3xl">${d.counts.students}</span><span class="text-xs muted">students</span></div></div>
      <ul class="mt-5 grid grid-cols-2 gap-2 text-sm">${d.charts.by_course.map((c, i) => `<li class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full" style="background:${t.palette[i]}"></span>${c.label}<b class="ml-auto">${c.value}</b></li>`).join('')}</ul>
    </div>

    <div class="card card-pad reveal xl:col-span-2">
      <div class="flex items-center justify-between"><div><h3 class="card-title">Daily attendance</h3><p class="text-xs muted">College-wide, last 30 days</p></div><a href="#/attendance" class="btn-ghost btn-sm">Details</a></div>
      <div class="mt-4 h-60"><canvas id="attChart"></canvas></div>
    </div>
    <div class="card card-pad reveal">
      <h3 class="card-title">Fee status</h3><p class="text-xs muted">Current semester, ${d.counts.students} students</p>
      <div class="mt-5 flex h-3 overflow-hidden rounded-full">
        ${['paid', 'partial', 'unpaid'].map((k, i) => `<div class="fee-seg h-3" style="width:${(d.fee.status[k] / d.counts.students) * 100}%;background:${[t.pine, t.marigold, t.coral][i]}"></div>`).join('')}
      </div>
      <ul class="mt-5 space-y-3 text-sm">
        <li class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-pine-500"></span>Fully paid<b class="ml-auto">${d.fee.status.paid}</b></li>
        <li class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-marigold-400"></span>Partially paid<b class="ml-auto">${d.fee.status.partial}</b></li>
        <li class="flex items-center gap-2"><span class="h-2.5 w-2.5 rounded-full bg-coral-500"></span>Not paid<b class="ml-auto">${d.fee.status.unpaid}</b></li>
      </ul>
      <a href="#/fees/dues" class="btn-ghost btn-sm mt-5 w-full">Open due list</a>
    </div>
    <div class="card card-pad reveal">
      <h3 class="card-title">Attendance by course</h3><p class="text-xs muted">Overall this semester</p>
      <div class="mt-4 h-52"><canvas id="courseAttChart"></canvas></div>
    </div>

    <div class="card reveal xl:col-span-2">
      <div class="flex items-center justify-between px-6 pt-5"><h3 class="card-title">Recent payments</h3><a href="#/fees/payments" class="text-xs font-semibold text-pine-700 hover:underline dark:text-pine-300">View all</a></div>
      <ul class="divide-y divide-paper-200 px-6 pb-3 pt-2 dark:divide-night-700">${d.recent_payments.map((p) => `
        <li class="flex items-center gap-3 py-3">${avatar(p.name)}<div class="min-w-0"><p class="truncate text-sm font-semibold">${esc(p.name)}</p><p class="font-mono text-[11px] muted">${esc(p.receipt_no)} · ${esc(p.course_code)}</p></div>
        <div class="ml-auto text-right"><p class="text-sm font-bold">${inr(p.amount)}</p><p class="text-[11px] muted">${esc(p.method)} · ${timeAgo(p.paid_at)}</p></div></li>`).join('')}</ul>
    </div>
    <div class="card card-pad reveal">
      <h3 class="card-title">Activity</h3>
      <ol class="relative mt-4 space-y-4 border-l border-paper-300 pl-5 dark:border-night-600">${d.activity.map((a) => `
        <li class="relative"><span class="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-marigold-400 ring-4 ring-white dark:ring-night-800"></span>
        <p class="text-[13px] leading-snug">${esc(a.action)}</p><p class="text-[11px] muted">${timeAgo(a.created_at)}</p></li>`).join('')}</ol>
    </div>
    <div class="card card-pad reveal">
      <div class="flex items-center justify-between"><h3 class="card-title">Notices</h3><a href="#/notices" class="text-xs font-semibold text-pine-700 hover:underline dark:text-pine-300">All</a></div>
      ${noticeList(d.notices)}
    </div>
  </div>`;

  countUp(view); reveal(view);
  gsap.from('.fee-seg', { width: 0, duration: 1.2, ease: 'power3.out', stagger: 0.1 });

  // ---- Fee bar chart ----
  const fctx = document.getElementById('feeChart').getContext('2d');
  const grad = fctx.createLinearGradient(0, 0, 0, 280);
  grad.addColorStop(0, t.pine); grad.addColorStop(1, 'rgba(30,138,121,.25)');
  makeChart(fctx, {
    type: 'bar',
    data: { labels: d.charts.fee_by_month.map((m) => monthLabel(m.month)), datasets: [{ label: 'Collected', data: d.charts.fee_by_month.map((m) => m.amount), backgroundColor: grad, hoverBackgroundColor: t.marigold, borderRadius: 8, maxBarThickness: 38 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ' ' + inr(c.raw) } } }, scales: { y: { ticks: { callback: (v) => '₹' + (v / 100000).toFixed(1) + 'L' }, grid: { drawTicks: false } }, x: { grid: { display: false } } } },
  });
  // ---- Course doughnut ----
  makeChart(document.getElementById('courseChart'), {
    type: 'doughnut',
    data: { labels: d.charts.by_course.map((c) => c.label), datasets: [{ data: d.charts.by_course.map((c) => c.value), backgroundColor: t.palette, borderWidth: 0, hoverOffset: 6 }] },
    options: { cutout: '74%', plugins: { legend: { display: false } } },
  });
  // ---- Attendance line ----
  const actx = document.getElementById('attChart').getContext('2d');
  const g2 = actx.createLinearGradient(0, 0, 0, 240);
  g2.addColorStop(0, 'rgba(249,174,37,.35)'); g2.addColorStop(1, 'rgba(249,174,37,0)');
  makeChart(actx, {
    type: 'line',
    data: { labels: d.charts.attendance_trend.map((r) => shortDay(r.date)), datasets: [
      { label: 'Attendance %', data: d.charts.attendance_trend.map((r) => r.pct), borderColor: t.marigold, backgroundColor: g2, fill: true, tension: 0.4, pointRadius: 0, pointHoverRadius: 5, borderWidth: 2.5 },
      { label: '75% rule', data: d.charts.attendance_trend.map(() => 75), borderColor: t.coral, borderDash: [5, 5], pointRadius: 0, borderWidth: 1.5, fill: false },
    ] },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } }, scales: { y: { min: 50, max: 100, ticks: { callback: (v) => v + '%' } }, x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } } } },
  });
  // ---- Course attendance ----
  makeChart(document.getElementById('courseAttChart'), {
    type: 'bar',
    data: { labels: d.charts.course_attendance.map((c) => c.label), datasets: [{ data: d.charts.course_attendance.map((c) => c.value), backgroundColor: d.charts.course_attendance.map((c) => (c.value < 75 ? t.coral : t.pineDark)), borderRadius: 6, maxBarThickness: 18 }] },
    options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { min: 50, max: 100, ticks: { callback: (v) => v + '%' } }, y: { grid: { display: false } } } },
  });
}

// =====================================================================
async function renderTeacher(view) {
  const d = await api('/dashboard/teacher');
  const t = chartTheme();
  const nowHM = new Date().toTimeString().slice(0, 5);
  view.innerHTML = `
  <div class="grid gap-4 xl:grid-cols-4">
    <div class="xl:col-span-2 xl:row-span-2">${hero(`
      <p class="text-sm text-pine-100/70">${longDate()}</p>
      <h2 class="mt-2 font-display text-3xl font-semibold">${greet()}, ${esc(state.user.name)}.</h2>
      <p class="mt-2 text-pine-50/80">${esc(state.user.designation)}, ${esc(state.user.department)} · ${esc(state.user.employee_id)}</p>
      <p class="eyebrow mt-6 !text-pine-200/60">Today's classes</p>
      <ol class="mt-3 space-y-2">${d.today.length ? d.today.map((c) => {
        const live = nowHM >= c.start_time && nowHM < c.end_time;
        return `<li class="flex items-center gap-3 rounded-xl ${live ? 'bg-marigold-400 text-pine-950' : 'bg-white/[.07]'} px-4 py-3">
          <span class="font-mono text-xs ${live ? '' : 'text-pine-100/70'}">${c.start_time}–${c.end_time}</span>
          <span class="font-semibold">${esc(c.code)}</span><span class="hidden truncate text-sm sm:inline ${live ? '' : 'text-pine-100/80'}">${esc(c.name)}</span>
          <span class="ml-auto text-xs ${live ? 'font-bold' : 'text-pine-100/70'}">${esc(c.course_code)}-${c.semester} · ${esc(c.room)}</span>
          <a href="#/attendance/${c.subject_id}" class="rounded-lg ${live ? 'bg-pine-950 text-white' : 'bg-white/10'} p-1.5" title="Mark attendance"><i data-lucide="check-check" class="h-4 w-4"></i></a></li>`;
      }).join('') : '<li class="rounded-xl bg-white/[.07] px-4 py-3 text-sm text-pine-100/80">No classes scheduled today. Enjoy the free time!</li>'}</ol>`)}</div>
    ${kpi({ label: 'My subjects', value: d.counts.subjects, icon: 'book-open', caption: `${d.counts.classes_week} periods every week` })}
    ${kpi({ label: 'Students taught', value: d.counts.students, icon: 'users-round', tone: 'sky', caption: 'across all my classes' })}
    ${kpi({ label: 'Classes today', value: d.counts.classes_today, icon: 'clock-3', tone: 'marigold', caption: new Date().toLocaleDateString('en-IN', { weekday: 'long' }) })}
    ${kpi({ label: 'Leave to review', value: d.counts.pending_leaves, icon: 'plane', tone: 'coral', caption: 'student requests pending' })}

    <div class="card card-pad reveal xl:col-span-2">
      <h3 class="card-title">Attendance in my subjects</h3><p class="text-xs muted">Average % per subject</p>
      <div class="mt-4 h-64"><canvas id="subChart"></canvas></div>
    </div>
    <div class="card reveal xl:col-span-2">
      <div class="flex items-center justify-between px-6 pt-5"><h3 class="card-title">Students needing attention</h3><span class="badge-red">below 75%</span></div>
      <ul class="divide-y divide-paper-200 px-6 pb-3 pt-2 dark:divide-night-700">${d.low_attendance.length ? d.low_attendance.map((s) => `
        <li class="flex items-center gap-3 py-2.5">${avatar(s.name, 'h-8 w-8 text-[11px]')}<div><p class="text-sm font-semibold">${esc(s.name)}</p><p class="font-mono text-[11px] muted">${esc(s.enrollment_no)} · ${esc(s.code)}</p></div><span class="ml-auto">${pctBadge(s.pct)}</span></li>`).join('') : '<li class="py-6 text-center text-sm muted">Everyone is above 75%. 🎉</li>'}</ul>
    </div>

    <div class="xl:col-span-3"><h3 class="mb-3 mt-2 font-display text-xl font-semibold">My subjects</h3>
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">${d.subjects.map((s) => `
        <div class="card card-pad hover-lift reveal">
          <div class="flex items-start justify-between"><span class="badge-gray font-mono">${esc(s.code)}</span><span class="${s.type === 'Practical' ? 'badge-blue' : 'badge-green'}">${s.type}</span></div>
          <h4 class="mt-3 font-semibold leading-snug">${esc(s.name)}</h4>
          <p class="mt-1 text-xs muted">${esc(s.course_code)} · Semester ${s.semester} · ${s.students} students · ${s.classes_held} classes held</p>
          <div class="mt-4 flex items-center gap-3"><div class="h-2 flex-1 rounded-full bg-paper-200 dark:bg-night-700"><div class="h-2 rounded-full ${s.attendance_pct < 75 ? 'bg-coral-500' : 'bg-pine-500'}" style="width:${s.attendance_pct || 0}%"></div></div><span class="text-xs font-bold">${s.attendance_pct ?? 0}%</span></div>
          <div class="mt-4 flex gap-2"><a href="#/attendance/${s.id}" class="btn-primary btn-sm"><i data-lucide="check-check"></i>Attendance</a><a href="#/exams" class="btn-ghost btn-sm"><i data-lucide="file-pen-line"></i>Marks</a></div>
        </div>`).join('')}</div></div>
    <div class="card card-pad reveal mt-2 self-start xl:mt-11"><h3 class="card-title">Notices</h3>${noticeList(d.notices)}</div>
  </div>`;
  countUp(view); reveal(view);
  makeChart(document.getElementById('subChart'), {
    type: 'bar',
    data: { labels: d.subjects.map((s) => s.code), datasets: [{ label: 'Attendance %', data: d.subjects.map((s) => s.attendance_pct || 0), backgroundColor: d.subjects.map((s) => (s.attendance_pct < 75 ? t.coral : t.pine)), borderRadius: 8, maxBarThickness: 42 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, ticks: { callback: (v) => v + '%' } }, x: { grid: { display: false } } } },
  });
}

// =====================================================================
async function renderStudent(view) {
  const d = await api('/dashboard/student');
  const t = chartTheme();
  const a = d.attendance;
  const p = d.profile;
  const circ = 2 * Math.PI * 52;
  view.innerHTML = `
  ${a.is_low ? `<div class="reveal mb-4 flex items-start gap-3 rounded-xl2 border border-coral-100 bg-coral-50 p-4 text-coral-600 dark:border-coral-500/30 dark:bg-coral-500/10 dark:text-coral-400"><i data-lucide="siren" class="mt-0.5 h-5 w-5"></i><div><p class="font-semibold">Low attendance alert</p><p class="text-sm">Your overall attendance is ${a.overall}%. A minimum of 75% is required to sit in the end-semester exams.</p></div></div>` : ''}
  ${a.subjects.some((s) => s.is_low) && !a.is_low ? `<div class="reveal mb-4 flex items-start gap-3 rounded-xl2 border border-marigold-200 bg-marigold-50 p-4 text-marigold-700 dark:border-marigold-700/40 dark:bg-marigold-700/10 dark:text-marigold-300"><i data-lucide="triangle-alert" class="mt-0.5 h-5 w-5"></i><div><p class="font-semibold">Attendance below 75% in ${a.subjects.filter((s) => s.is_low).map((s) => s.code).join(', ')}</p><p class="text-sm">Attend the next ${Math.max(...a.subjects.map((s) => s.classes_needed))} classes without a break to get back above the limit.</p></div></div>` : ''}
  <div class="grid gap-4 xl:grid-cols-4">
    <div class="xl:col-span-2">${hero(`
      <div class="flex flex-wrap items-center gap-6">
        <div class="relative h-32 w-32 shrink-0">
          <svg viewBox="0 0 120 120" class="h-32 w-32 -rotate-90"><circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="10"/>
          <circle id="ring" cx="60" cy="60" r="52" fill="none" stroke="${a.is_low ? '#F0707A' : '#F9AE25'}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ}"/></svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center"><span class="font-display text-3xl font-semibold" data-countup="${a.overall}" data-decimals="1" data-suffix="%">0%</span><span class="text-[10px] uppercase tracking-widest text-pine-100/70">attendance</span></div>
        </div>
        <div class="min-w-0">
          <p class="text-sm text-pine-100/70">${greet()},</p>
          <h2 class="font-display text-3xl font-semibold">${esc(p.name)}</h2>
          <p class="mt-1 text-pine-50/80">${esc(p.course_name)} · Semester ${p.semester} · Section ${esc(p.section)}</p>
          <div class="mt-3 flex flex-wrap gap-2 text-xs"><span class="rounded-full bg-white/10 px-3 py-1 font-mono">${esc(p.enrollment_no)}</span><span class="rounded-full bg-white/10 px-3 py-1">${a.attended}/${a.total} lectures attended</span></div>
        </div>
      </div>`)}</div>
    ${kpi({ label: 'Fee due', value: d.fees.total_due, prefix: '₹', icon: 'wallet', tone: d.fees.total_due ? 'coral' : 'pine', caption: d.fees.total_due ? `<a href="#/fees" class="font-semibold text-pine-700 hover:underline dark:text-pine-300">Pay online now →</a>` : 'All fees cleared' })}
    ${kpi({ label: 'Latest SGPA', value: d.result ? d.result.sgpa : 0, decimals: 2, icon: 'award', tone: 'marigold', caption: d.result ? esc(d.result.exam) : 'No result published yet' })}

    <div class="card card-pad reveal xl:col-span-2">
      <div class="flex items-center justify-between"><div><h3 class="card-title">Subject-wise attendance</h3><p class="text-xs muted">Red bars are below the 75% rule</p></div><a href="#/attendance" class="btn-ghost btn-sm">Details</a></div>
      <div class="mt-4 h-64"><canvas id="stuAtt"></canvas></div>
    </div>
    <div class="card card-pad reveal">
      <h3 class="card-title">Today's classes</h3>
      <ol class="mt-3 space-y-2">${d.today.length ? d.today.map((c) => `<li class="flex gap-3 rounded-xl bg-paper-100 p-3 dark:bg-night-700"><span class="font-mono text-[11px] text-pine-700 dark:text-pine-300">${c.start_time}<br>${c.end_time}</span><div class="min-w-0"><p class="truncate text-sm font-semibold">${esc(c.name)}</p><p class="text-[11px] muted">${esc(c.teacher || '')} · ${esc(c.room)}</p></div></li>`).join('') : '<li class="py-8 text-center text-sm muted">No classes today</li>'}</ol>
    </div>
    <div class="card card-pad reveal">
      <h3 class="card-title">Latest result</h3>
      ${d.result ? `<p class="text-xs muted">${esc(d.result.exam)}</p>
      <div class="mt-3 grid grid-cols-3 gap-2">${d.result.subjects.map((s) => `<div class="rounded-xl bg-paper-100 p-2.5 text-center dark:bg-night-700"><p class="font-mono text-[10px] muted">${esc(s.code)}</p><p class="font-display text-xl font-semibold ${s.grade === 'F' ? 'text-coral-500' : 'text-pine-700 dark:text-pine-300'}">${s.grade}</p></div>`).join('')}</div>
      <div class="mt-3 flex items-center justify-between text-sm"><span class="muted">${d.result.percentage}%</span><span class="${statusBadge(d.result.status)}">${esc(d.result.status)}</span></div>
      <a href="#/exams" class="btn-ghost btn-sm mt-4 w-full">View marksheet</a>` : emptyState('Results will appear here once published', 'award')}
    </div>

    <div class="card card-pad reveal xl:col-span-2"><div class="flex items-center justify-between"><h3 class="card-title">Notice board</h3><a href="#/notices" class="text-xs font-semibold text-pine-700 hover:underline dark:text-pine-300">All notices</a></div>${noticeList(d.notices)}</div>
    <div class="card card-pad reveal">
      <h3 class="card-title">Books with me</h3>
      <ul class="mt-3 space-y-2">${d.books.length ? d.books.map((b) => `<li class="flex items-center gap-3"><span class="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15"><i data-lucide="book" class="h-4 w-4"></i></span><div class="min-w-0"><p class="truncate text-sm font-semibold">${esc(b.title)}</p><p class="text-[11px] muted">Due ${fmtDate(b.due_date)}</p></div></li>`).join('') : '<li class="py-6 text-center text-sm muted">No books issued</li>'}</ul>
    </div>
    <div class="card card-pad reveal">
      <h3 class="card-title">My leave requests</h3>
      <ul class="mt-3 space-y-2">${d.leaves.length ? d.leaves.map((l) => `<li class="flex items-center justify-between rounded-xl bg-paper-100 px-3 py-2.5 text-sm dark:bg-night-700"><span>${esc(l.leave_type)} · ${fmtDate(l.from_date)}</span><span class="${statusBadge(l.status)}">${l.status}</span></li>`).join('') : '<li class="py-6 text-center text-sm muted">No leave requests</li>'}</ul>
      <a href="#/leaves" class="btn-ghost btn-sm mt-4 w-full">Apply for leave</a>
    </div>
  </div>`;
  countUp(view); reveal(view);
  gsap.to('#ring', { strokeDashoffset: circ * (1 - a.overall / 100), duration: 1.6, ease: 'power3.out', delay: 0.2 });
  makeChart(document.getElementById('stuAtt'), {
    type: 'bar',
    data: { labels: a.subjects.map((s) => s.code), datasets: [{ label: 'Attendance %', data: a.subjects.map((s) => s.percentage), backgroundColor: a.subjects.map((s) => (s.is_low ? t.coral : t.pine)), borderRadius: 8, maxBarThickness: 40 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { afterLabel: (c) => { const s = a.subjects[c.dataIndex]; return `${s.present + s.leave}/${s.total} classes`; } } } }, scales: { y: { min: 0, max: 100, ticks: { callback: (v) => v + '%' } }, x: { grid: { display: false } } } },
  });
}
