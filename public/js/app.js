/**
 * app.js - the dashboard "shell": sidebar, top bar, theme, and a small hash router.
 * Each page lives in /js/pages/<name>.js and exports { title, render(view) }.
 * URL example: /app#/students  ->  loads pages/students.js
 */
import { api } from './core/api.js';
import { state } from './core/state.js';
import { icons, initials, destroyCharts, esc } from './core/ui.js';

// ---- menu for every role: [route, label, lucide icon] ----
const MENUS = {
  admin: [
    ['dashboard', 'Dashboard', 'layout-dashboard'], ['students', 'Students', 'graduation-cap'], ['teachers', 'Teachers', 'presentation'],
    ['courses', 'Courses & Subjects', 'book-open'], ['attendance', 'Attendance', 'calendar-check-2'], ['fees', 'Fees', 'wallet'],
    ['exams', 'Exams & Results', 'file-badge-2'], ['timetable', 'Timetable', 'calendar-range'], ['notices', 'Notice Board', 'megaphone'],
    ['library', 'Library', 'library-big'], ['leaves', 'Leave Requests', 'plane'], ['reports', 'Reports', 'file-spreadsheet'],
  ],
  teacher: [
    ['dashboard', 'Dashboard', 'layout-dashboard'], ['attendance', 'Mark Attendance', 'calendar-check-2'], ['exams', 'Marks Entry', 'file-pen-line'],
    ['students', 'My Students', 'users-round'], ['timetable', 'My Timetable', 'calendar-range'], ['notices', 'Notice Board', 'megaphone'],
    ['leaves', 'Leave', 'plane'], ['library', 'Library', 'library-big'],
  ],
  student: [
    ['dashboard', 'Dashboard', 'layout-dashboard'], ['attendance', 'My Attendance', 'calendar-check-2'], ['fees', 'Fees & Payments', 'wallet'],
    ['exams', 'Results', 'award'], ['timetable', 'Timetable', 'calendar-range'], ['notices', 'Notice Board', 'megaphone'],
    ['library', 'Library', 'library-big'], ['leaves', 'Leave', 'plane'],
  ],
};
const SECTIONS = { admin: { 1: 'Overview', 3: 'Academics', 5: 'Operations' } };

gsap.ticker.lagSmoothing(0); // keep animation timing exact even when charts are drawing
const view = document.getElementById('view');
const body = document.body;

async function boot() {
  try { state.user = (await api('/auth/me')).user; } catch { return; }
  const u = state.user;
  if (document.documentElement.dataset.collapsed) body.classList.add('collapsed');
  document.getElementById('userName').textContent = u.name;
  document.getElementById('userRole').textContent = u.role === 'student' ? `${u.course_code} · Sem ${u.semester}` : u.role;
  document.getElementById('avatar').textContent = initials(u.name);
  document.getElementById('roleLabel').textContent = `${u.role} portal`;
  const y = new Date().getFullYear(), m = new Date().getMonth();
  document.getElementById('sessionYear').textContent = m >= 6 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`;
  buildNav();
  bindShell();
  window.addEventListener('hashchange', route);
  route();
  api('/notices?limit=1').then((r) => { if (r.data.length) document.getElementById('bellDot').classList.remove('hidden'); }).catch(() => {});
}

function buildNav() {
  const items = MENUS[state.user.role];
  const sec = SECTIONS[state.user.role] || {};
  document.getElementById('nav').innerHTML = items.map(([r, label, icon], i) => `
    ${sec[i] ? `<p class="hide-collapsed px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-pine-200/40">${sec[i]}</p>` : ''}
    <a href="#/${r}" data-route="${r}" class="nav-link nav-in" style="animation-delay:${80 + i * 35}ms" title="${esc(label)}"><i data-lucide="${icon}"></i><span class="hide-collapsed">${label}</span></a>`).join('');
  icons(); // the slide-in of menu items is a CSS keyframe animation (.nav-in) with a staggered delay
}

function bindShell() {
  // theme
  const themeBtn = document.getElementById('themeBtn');
  const paint = () => { themeBtn.innerHTML = `<i data-lucide="${document.documentElement.classList.contains('dark') ? 'sun' : 'moon'}"></i>`; icons(); };
  paint();
  themeBtn.onclick = () => {
    const dark = document.documentElement.classList.toggle('dark');
    localStorage.theme = dark ? 'dark' : 'light';
    paint();
    route(); // re-render so charts pick up the new colours
  };
  // sidebar collapse (desktop) / slide-in (mobile)
  document.getElementById('menuBtn').onclick = () => {
    if (window.innerWidth < 1024) { body.classList.toggle('nav-open'); document.getElementById('backdrop').classList.toggle('hidden'); }
    else { body.classList.toggle('collapsed'); localStorage.sidebar = body.classList.contains('collapsed') ? 'collapsed' : ''; }
  };
  document.getElementById('backdrop').onclick = closeMobileNav;
  // user menu
  const menu = document.getElementById('userMenu');
  document.getElementById('userBtn').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); if (!menu.classList.contains('hidden')) gsap.from(menu, { y: -6, opacity: 0, duration: 0.2 }); };
  document.addEventListener('click', () => menu.classList.add('hidden'));
  document.getElementById('logoutBtn').onclick = async () => { await api('/auth/logout', { method: 'POST' }); location.href = '/'; };
  // quick page search ("/" to focus)
  const input = document.getElementById('globalSearch');
  const results = document.getElementById('searchResults');
  input.addEventListener('input', () => {
    const q = input.value.toLowerCase().trim();
    const hits = MENUS[state.user.role].filter(([, l]) => l.toLowerCase().includes(q));
    results.innerHTML = hits.map(([r, l, i]) => `<a href="#/${r}" class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-paper-100 dark:hover:bg-night-700"><i data-lucide="${i}" class="h-4 w-4 text-pine-600"></i>${l}</a>`).join('') || '<p class="px-3 py-2 text-sm muted">No match</p>';
    results.classList.toggle('hidden', !q);
    icons();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = results.querySelector('a'); if (a) { location.hash = a.getAttribute('href'); input.value = ''; results.classList.add('hidden'); } } });
  input.addEventListener('blur', () => setTimeout(() => results.classList.add('hidden'), 150));
  document.addEventListener('keydown', (e) => { if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) { e.preventDefault(); input.focus(); } });
}

const closeMobileNav = () => { body.classList.remove('nav-open'); document.getElementById('backdrop').classList.add('hidden'); };

// ---- router ----
async function route() {
  const [name, ...params] = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/');
  const allowed = MENUS[state.user.role].map((m) => m[0]).concat('profile');
  const page = allowed.includes(name) ? name : 'dashboard';
  document.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('active', a.dataset.route === page));
  const label = (MENUS[state.user.role].find((m) => m[0] === page) || [, 'My Profile'])[1];
  document.getElementById('pageTitle').textContent = label;
  document.getElementById('crumb').textContent = `${state.user.role} / ${label}`;
  document.title = `${label} · SmartCampus`;
  closeMobileNav();
  destroyCharts();
  document.getElementById('modalRoot').innerHTML = ''; // close any open dialog when the page changes
  view.innerHTML = '<div class="grid gap-4 md:grid-cols-4">' + '<div class="skeleton h-32"></div>'.repeat(4) + '</div><div class="skeleton mt-4 h-80"></div>';
  try {
    const mod = await import(`./pages/${page}.js`);
    view.innerHTML = '';
    view.classList.remove('view-enter'); void view.offsetWidth; view.classList.add('view-enter');
    await mod.default.render(view, params);
    icons();
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="card card-pad text-center"><p class="font-semibold">Could not load this page</p><p class="mt-1 text-sm muted">${esc(err.message)}</p></div>`;
  }
  window.scrollTo({ top: 0 });
}

boot();
