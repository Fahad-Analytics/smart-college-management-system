/**
 * pages/reports.js - one-click CSV exports (open in Excel / Google Sheets)
 */
import { api } from '../core/api.js';
import { pageHeader, esc, icons, download, reveal, toast } from '../core/ui.js';

const META = {
  students: ['graduation-cap', 'All students with course, semester, contact and guardian details.'],
  teachers: ['presentation', 'Faculty list with department, designation and joining date.'],
  attendance: ['calendar-check-2', 'Classes held, attended and percentage of every student with SHORT remark below 75%.'],
  payments: ['receipt-indian-rupee', 'Every fee receipt with mode, transaction id and date.'],
  dues: ['hourglass', 'Students with balance fee for the current semester.'],
  results: ['file-badge-2', 'Subject-wise internal, external and total marks for all exams.'],
  library: ['library-big', 'Book issue register with due dates, returns and fines.'],
};

export default {
  async render(view) {
    const { data } = await api('/reports');
    view.innerHTML = `${pageHeader('Reports', 'Export any register as a CSV file. It opens directly in MS Excel or Google Sheets.')}
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">${data.map((r) => `
        <article class="card card-pad reveal hover-lift flex flex-col">
          <div class="flex items-start justify-between"><span class="kpi-icon bg-pine-50 text-pine-700 dark:bg-pine-900/40 dark:text-pine-200"><i data-lucide="${META[r.key][0]}"></i></span><span class="badge-gray">${r.rows} rows</span></div>
          <h3 class="mt-4 font-semibold">${esc(r.title)}</h3><p class="mt-1 flex-1 text-sm muted">${META[r.key][1]}</p>
          <button class="btn-ghost mt-5" data-k="${r.key}"><i data-lucide="file-down"></i>Download CSV</button>
        </article>`).join('')}</div>`;
    icons(); reveal(view);
    view.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { download(`/api/reports/${b.dataset.k}.csv`); toast('Download started'); }));
  },
};
