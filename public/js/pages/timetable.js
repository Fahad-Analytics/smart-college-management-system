/**
 * pages/timetable.js - weekly timetable grid (Mon-Sat x 6 periods)
 * Admin edits any class; teachers see their own teaching schedule; students see their class.
 */
import { api, qs } from '../core/api.js';
import { state, getCourses } from '../core/state.js';
import { pageHeader, formModal, toast, esc, icons, semesterOptions, confirmDialog, reveal } from '../core/ui.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PERIODS = [['09:30', '10:20'], ['10:20', '11:10'], ['11:20', '12:10'], ['12:10', '13:00'], ['13:40', '14:30'], ['14:30', '15:20']];
const COLORS = ['bg-pine-50 border-pine-200 text-pine-900 dark:bg-pine-900/40 dark:border-pine-800 dark:text-pine-100', 'bg-marigold-50 border-marigold-200 text-marigold-700 dark:bg-marigold-700/15 dark:border-marigold-700/40 dark:text-marigold-200',
  'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-500/10 dark:border-sky-500/30 dark:text-sky-200', 'bg-violet-50 border-violet-200 text-violet-800 dark:bg-violet-500/10 dark:border-violet-500/30 dark:text-violet-200',
  'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200', 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-200'];

export default {
  async render(view) {
    const role = state.user.role;
    const f = { course_id: '', semester: 5 };
    let courses = [];
    if (role === 'admin') { courses = await getCourses(); f.course_id = courses[0].id; }
    view.innerHTML = `${pageHeader(role === 'teacher' ? 'My Timetable' : 'Timetable', role === 'admin' ? 'Click an empty slot to add a lecture, or a lecture to change it. Teacher clashes are blocked automatically.' : 'Your weekly schedule. Today is highlighted.',
      role === 'admin' ? `<select id="c" class="input w-auto">${courses.map((c) => `<option value="${c.id}">${c.code}</option>`).join('')}</select><select id="s" class="input w-auto">${semesterOptions(6).map((o) => `<option value="${o.value}" ${o.value === 5 ? 'selected' : ''}>${o.label}</option>`).join('')}</select>` : '<button onclick="window.print()" class="btn-ghost no-print"><i data-lucide="printer"></i>Print</button>')}
      <div id="grid" class="card overflow-x-auto p-4"></div><div id="legend" class="mt-4 flex flex-wrap gap-2"></div>`;
    icons();
    const load = async () => {
      const res = await api('/timetable' + (role === 'admin' ? qs(f) : ''));
      const rows = res.data;
      const colorOf = {};
      [...new Set(rows.map((r) => r.subject_code))].forEach((c, i) => (colorOf[c] = COLORS[i % COLORS.length]));
      const todayIdx = (new Date().getDay() + 6) % 7; // 0 = Monday
      const nowHM = new Date().toTimeString().slice(0, 5);
      const cell = (day, p) => {
        const items = rows.filter((r) => r.day === day && r.period === p);
        if (!items.length) return role === 'admin' ? `<button class="slot flex h-full min-h-[84px] w-full items-center justify-center rounded-xl border border-dashed border-paper-300 text-slate-300 transition hover:border-pine-400 hover:text-pine-500 dark:border-night-600" data-day="${day}" data-p="${p}"><i data-lucide="plus" class="h-4 w-4"></i></button>` : '<div class="min-h-[84px] rounded-xl bg-paper-100/60 dark:bg-night-700/30"></div>';
        return items.map((r) => {
          const live = day - 1 === todayIdx && nowHM >= r.start_time && nowHM < r.end_time;
          return `<button class="lec reveal block h-full min-h-[84px] w-full rounded-xl border p-2.5 text-left transition hover:-translate-y-0.5 hover:shadow-soft ${colorOf[r.subject_code]} ${live ? 'ring-2 ring-marigold-400' : ''}" data-id="${r.id}">
            <p class="font-mono text-[11px] font-semibold opacity-80">${esc(r.subject_code)}${role === 'teacher' ? ` · ${esc(r.course_code)}-${r.semester}` : ''}</p>
            <p class="mt-0.5 line-clamp-2 text-[12.5px] font-semibold leading-snug">${esc(r.subject_name)}</p>
            <p class="mt-1 text-[10.5px] opacity-70">${esc(r.room || '')}${role !== 'teacher' && r.teacher_name ? ' · ' + esc(r.teacher_name.replace(/^(Dr\.|Mr\.|Ms\.)\s*/, '')) : ''}</p>${live ? '<span class="mt-1 inline-block rounded bg-marigold-400 px-1.5 text-[10px] font-bold text-pine-950">NOW</span>' : ''}</button>`;
        }).join('');
      };
      document.getElementById('grid').innerHTML = `<table class="w-full min-w-[900px] border-separate border-spacing-1.5"><thead><tr><th class="w-24"></th>${DAYS.map((d, i) => `<th class="pb-2 text-xs font-semibold uppercase tracking-wider ${i === todayIdx ? 'text-marigold-600' : 'muted'}">${d}${i === todayIdx ? ' · today' : ''}</th>`).join('')}</tr></thead>
        <tbody>${PERIODS.map(([s, e], pi) => `${pi === 4 ? `<tr><td></td><td colspan="6" class="py-1 text-center text-[11px] font-semibold uppercase tracking-[0.3em] text-slate-400">Lunch break 13:00 – 13:40</td></tr>` : ''}<tr><td class="pr-2 align-top"><p class="text-xs font-bold">Period ${pi + 1}</p><p class="font-mono text-[11px] muted">${s}–${e}</p></td>
          ${DAYS.map((_, di) => `<td class="align-top ${di === todayIdx ? 'rounded-xl bg-marigold-50/60 dark:bg-marigold-700/5' : ''}">${cell(di + 1, pi + 1)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      const subs = [...new Map(rows.map((r) => [r.subject_code, r])).values()];
      document.getElementById('legend').innerHTML = subs.map((r) => `<span class="rounded-lg border px-2.5 py-1 text-xs ${colorOf[r.subject_code]}"><b class="font-mono">${esc(r.subject_code)}</b> ${esc(r.subject_name)}${r.teacher_name && role !== 'teacher' ? ' — ' + esc(r.teacher_name) : ''}</span>`).join('');
      icons(); reveal(view);
      if (role !== 'admin') return;
      const subjects = (await api('/subjects' + qs({ course_id: f.course_id, semester: f.semester }))).data;
      const fields = (day, p) => [
        { name: 'subject_id', label: 'Subject', type: 'select', required: true, options: subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })), col: 2 },
        { name: 'day', label: 'Day', type: 'select', required: true, options: DAYS.map((d, i) => ({ value: i + 1, label: d })), default: day },
        { name: 'period', label: 'Period', type: 'select', required: true, options: PERIODS.map((x, i) => ({ value: i + 1, label: `Period ${i + 1}` })), default: p },
        { name: 'start_time', label: 'Start', type: 'time', required: true, default: PERIODS[p - 1][0] },
        { name: 'end_time', label: 'End', type: 'time', required: true, default: PERIODS[p - 1][1] },
        { name: 'room', label: 'Room', placeholder: 'LT-101' },
      ];
      const save = async (v) => { await api('/timetable', { method: 'POST', body: { ...v, course_id: f.course_id, semester: f.semester } }); toast('Timetable saved'); load(); };
      view.querySelectorAll('.slot').forEach((b) => (b.onclick = () => formModal({ title: `Add lecture · ${DAYS[b.dataset.day - 1]}, period ${b.dataset.p}`, fields: fields(Number(b.dataset.day), Number(b.dataset.p)), onSubmit: save })));
      view.querySelectorAll('.lec').forEach((b) => (b.onclick = () => {
        const r = rows.find((x) => x.id === Number(b.dataset.id));
        const m = formModal({ title: `Edit lecture · ${DAYS[r.day - 1]}, period ${r.period}`, fields: fields(r.day, r.period), values: r, onSubmit: save });
        const del = document.createElement('button'); del.className = 'btn-danger mr-auto'; del.innerHTML = 'Remove'; m.el.querySelector('.m-foot').prepend(del);
        del.onclick = async () => { if (await confirmDialog('Remove this lecture from the timetable?')) { await api('/timetable/' + r.id, { method: 'DELETE' }); m.close(); toast('Lecture removed'); load(); } };
      }));
    };
    if (role === 'admin') {
      document.getElementById('c').onchange = (e) => { f.course_id = e.target.value; load(); };
      document.getElementById('s').onchange = (e) => { f.semester = e.target.value; load(); };
    }
    load();
  },
};
