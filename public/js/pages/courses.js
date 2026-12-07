/**
 * pages/courses.js - Courses (programmes) and Subjects (admin)
 */
import { api, qs } from '../core/api.js';
import { getCourses, getTeachers, courseOptions, invalidate } from '../core/state.js';
import { pageHeader, tableHTML, formModal, confirmDialog, toast, esc, icons, semesterOptions, reveal } from '../core/ui.js';

const courseFields = [
  { name: 'code', label: 'Course code', required: true, placeholder: 'BCA' },
  { name: 'name', label: 'Course name', required: true, placeholder: 'Bachelor of Computer Applications' },
  { name: 'department', label: 'Department', required: true, placeholder: 'CS & IT' },
  { name: 'duration_years', label: 'Duration (years)', type: 'number', default: 3 },
  { name: 'total_semesters', label: 'Total semesters', type: 'number', default: 6 },
  { name: 'intake', label: 'Seats (intake)', type: 'number', default: 60 },
];

export default {
  async render(view) {
    const sf = { course_id: '', semester: '' };
    let courses = await getCourses();
    const teachers = await getTeachers();
    const subjectFields = [
      { name: 'code', label: 'Subject code', required: true, placeholder: 'BCA501' },
      { name: 'name', label: 'Subject name', required: true },
      { name: 'course_id', label: 'Course', type: 'select', required: true, options: courseOptions(courses) },
      { name: 'semester', label: 'Semester', type: 'select', required: true, options: semesterOptions(6) },
      { name: 'credits', label: 'Credits', type: 'number', default: 4 },
      { name: 'type', label: 'Type', type: 'select', options: [{ value: 'Theory', label: 'Theory' }, { value: 'Practical', label: 'Practical' }], placeholder: false },
      { name: 'teacher_id', label: 'Assigned teacher', type: 'select', options: teachers.map((t) => ({ value: t.id, label: `${t.name} (${t.employee_id})` })), placeholder: 'Not assigned', col: 2 },
    ];
    view.innerHTML = `${pageHeader('Courses & Subjects', 'Programmes offered by the college and the subjects taught in each semester.', `<button id="addCourse" class="btn-ghost"><i data-lucide="plus"></i>New course</button><button id="addSub" class="btn-primary"><i data-lucide="book-plus"></i>New subject</button>`)}
      <div id="courseCards" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"></div>
      <div class="card mt-6">
        <div class="flex flex-wrap items-center gap-3 border-b border-paper-200 p-4 dark:border-night-700">
          <h3 class="card-title mr-auto">Subjects</h3>
          <select id="sc" class="input w-auto"><option value="">All courses</option>${courses.map((c) => `<option value="${c.id}">${c.code}</option>`).join('')}</select>
          <select id="ss" class="input w-auto"><option value="">All semesters</option>${semesterOptions(6).map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}</select>
        </div><div id="subTable"></div></div>`;
    icons();
    const tones = ['from-pine-700 to-pine-900', 'from-marigold-500 to-marigold-700', 'from-sky-600 to-sky-800', 'from-violet-600 to-violet-800'];
    const loadCourses = async () => {
      invalidate('courses'); courses = await getCourses();
      document.getElementById('courseCards').innerHTML = courses.map((c, i) => `
        <article class="card reveal hover-lift overflow-hidden">
          <div class="relative bg-gradient-to-br ${tones[i % 4]} p-5 text-white"><div class="absolute inset-0 bg-grid opacity-20"></div>
            <p class="relative font-display text-3xl font-semibold">${esc(c.code)}</p><p class="relative mt-1 text-sm text-white/80">${esc(c.name)}</p></div>
          <div class="grid grid-cols-3 divide-x divide-paper-200 text-center dark:divide-night-700">
            <div class="p-3"><p class="text-lg font-bold">${c.student_count}</p><p class="text-[11px] muted">students</p></div>
            <div class="p-3"><p class="text-lg font-bold">${c.subject_count}</p><p class="text-[11px] muted">subjects</p></div>
            <div class="p-3"><p class="text-lg font-bold">${c.total_semesters}</p><p class="text-[11px] muted">semesters</p></div></div>
          <div class="flex items-center justify-between border-t border-paper-200 px-4 py-2.5 text-xs dark:border-night-700"><span class="muted">${esc(c.department)} · ${c.duration_years} yrs · ${c.intake} seats</span>
            <span><button class="icon-btn h-8 w-8" data-ec="${c.id}"><i data-lucide="pencil"></i></button><button class="icon-btn h-8 w-8 hover:!text-coral-500" data-dc="${c.id}"><i data-lucide="trash-2"></i></button></span></div>
        </article>`).join('');
      icons(); reveal(document.getElementById('courseCards'));
      document.querySelectorAll('[data-ec]').forEach((b) => (b.onclick = () => { const c = courses.find((x) => x.id === Number(b.dataset.ec)); formModal({ title: 'Edit course', fields: courseFields, values: c, onSubmit: async (v) => { await api('/courses/' + c.id, { method: 'PUT', body: v }); toast('Course updated'); loadCourses(); } }); }));
      document.querySelectorAll('[data-dc]').forEach((b) => (b.onclick = async () => { if (await confirmDialog('Delete this course?')) { try { await api('/courses/' + b.dataset.dc, { method: 'DELETE' }); toast('Course deleted'); loadCourses(); } catch (e) { toast(e.message, 'error'); } } }));
    };
    const loadSubjects = async () => {
      const rows = (await api('/subjects' + qs(sf))).data;
      document.getElementById('subTable').innerHTML = tableHTML([
        { label: 'Code', render: (s) => `<span class="font-mono text-xs font-semibold">${esc(s.code)}</span>` },
        { label: 'Subject', render: (s) => `<span class="font-medium">${esc(s.name)}</span>` },
        { label: 'Course', render: (s) => `<span class="badge-green">${esc(s.course_code)}</span> <span class="text-xs muted">Sem ${s.semester}</span>` },
        { label: 'Credits', key: 'credits' },
        { label: 'Type', render: (s) => `<span class="${s.type === 'Practical' ? 'badge-blue' : 'badge-gray'}">${s.type}</span>` },
        { label: 'Teacher', render: (s) => (s.teacher_name ? esc(s.teacher_name) : '<span class="badge-amber">Not assigned</span>') },
        { label: '', class: 'text-right', render: (s) => `<button class="icon-btn" data-es="${s.id}"><i data-lucide="pencil"></i></button><button class="icon-btn hover:!text-coral-500" data-ds="${s.id}"><i data-lucide="trash-2"></i></button>` },
      ], rows);
      icons();
      document.querySelectorAll('[data-es]').forEach((b) => (b.onclick = () => { const s = rows.find((x) => x.id === Number(b.dataset.es)); formModal({ title: 'Edit subject', fields: subjectFields, values: s, onSubmit: async (v) => { await api('/subjects/' + s.id, { method: 'PUT', body: v }); toast('Subject updated'); loadSubjects(); } }); }));
      document.querySelectorAll('[data-ds]').forEach((b) => (b.onclick = async () => { if (await confirmDialog('Delete this subject? Its attendance and marks will be removed too.')) { await api('/subjects/' + b.dataset.ds, { method: 'DELETE' }); toast('Subject deleted'); loadSubjects(); loadCourses(); } }));
    };
    document.getElementById('sc').onchange = (e) => { sf.course_id = e.target.value; loadSubjects(); };
    document.getElementById('ss').onchange = (e) => { sf.semester = e.target.value; loadSubjects(); };
    document.getElementById('addCourse').onclick = () => formModal({ title: 'New course', fields: courseFields, onSubmit: async (v) => { await api('/courses', { method: 'POST', body: v }); toast('Course created'); loadCourses(); } });
    document.getElementById('addSub').onclick = () => formModal({ title: 'New subject', fields: subjectFields, onSubmit: async (v) => { await api('/subjects', { method: 'POST', body: v }); toast('Subject created'); loadSubjects(); loadCourses(); } });
    await loadCourses(); loadSubjects();
  },
};
