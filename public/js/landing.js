/**
 * landing.js - animations and login logic for the landing page.
 * GSAP: hero entrance, underline draw, floating cards, count-up numbers.
 * AOS : reveal-on-scroll for the feature sections.
 */
(function () {
  lucide.createIcons();
  gsap.ticker.lagSmoothing(0);
  AOS.init({ duration: 700, once: true, easing: 'ease-out-cubic', offset: 60 });

  // ---------- Theme toggle (saved in localStorage) ----------
  const themeBtn = document.getElementById('themeBtn');
  const setIcon = () => {
    themeBtn.innerHTML = `<i data-lucide="${document.documentElement.classList.contains('dark') ? 'sun' : 'moon'}"></i>`;
    lucide.createIcons();
  };
  setIcon();
  themeBtn.addEventListener('click', () => {
    const dark = document.documentElement.classList.toggle('dark');
    localStorage.theme = dark ? 'dark' : 'light';
    setIcon();
  });

  // ---------- Hero entrance timeline ----------
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('.hero-in', { y: 28, opacity: 0, duration: 0.8, stagger: 0.1 })
      .from('.login-card', { y: 40, opacity: 0, scale: 0.97, duration: 0.9 }, 0.25)
      .from('.float-card', { opacity: 0, scale: 0.8, duration: 0.7, stagger: 0.12 }, 0.7);
    const path = document.getElementById('underline');
    const len = path.getTotalLength();
    gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.1, delay: 0.8, ease: 'power2.inOut' });

    // gentle floating motion
    document.querySelectorAll('.float-card').forEach((el, i) => {
      gsap.to(el, { y: i % 2 ? 10 : -10, duration: 2.6 + i * 0.4, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 1 });
    });
    gsap.to('#blob1', { x: 60, y: 40, duration: 12, repeat: -1, yoyo: true, ease: 'sine.inOut' });
    gsap.to('#blob2', { x: -50, y: 60, duration: 14, repeat: -1, yoyo: true, ease: 'sine.inOut' });

    // parallax of floating cards with the mouse
    window.addEventListener('mousemove', (e) => {
      const cx = e.clientX / window.innerWidth - 0.5, cy = e.clientY / window.innerHeight - 0.5;
      document.querySelectorAll('.float-card').forEach((el) => {
        const d = Number(el.dataset.depth || 10);
        gsap.to(el, { x: cx * d, rotate: cx * d * 0.15, duration: 0.8, overwrite: 'auto' });
      });
    });

    // magnetic call-to-action button
    document.querySelectorAll('.magnetic').forEach((btn) => {
      btn.addEventListener('mousemove', (e) => {
        const r = btn.getBoundingClientRect();
        gsap.to(btn, { x: (e.clientX - r.left - r.width / 2) * 0.25, y: (e.clientY - r.top - r.height / 2) * 0.35, duration: 0.3 });
      });
      btn.addEventListener('mouseleave', () => gsap.to(btn, { x: 0, y: 0, duration: 0.5, ease: 'elastic.out(1,0.4)' }));
    });
  }

  // ---------- Count-up statistics (real numbers from the database) ----------
  fetch('/api/public/stats').then((r) => r.json()).then((s) => {
    document.querySelectorAll('[data-count]').forEach((el) => {
      const target = s[el.dataset.count] || 0;
      const obj = { v: 0 };
      gsap.to(obj, { v: target, duration: 1.6, delay: 0.6, ease: 'power2.out', onUpdate: () => (el.textContent = Math.round(obj.v)) });
    });
  }).catch(() => {});

  // ---------- Role tabs + demo accounts ----------
  const DEMO = {
    admin: ['admin@college.edu', 'Admin@123'],
    teacher: ['teacher@college.edu', 'Teacher@123'],
    student: ['student@college.edu', 'Student@123'],
  };
  let role = new URLSearchParams(location.search).get('role') || 'admin';
  const slider = document.getElementById('roleSlider');
  const buttons = [...document.querySelectorAll('#roleTabs button')];
  function selectRole(r) {
    role = r;
    const i = buttons.findIndex((b) => b.dataset.role === r);
    slider.style.transform = `translateX(${i * 100}%)`;
    buttons.forEach((b) => b.classList.toggle('text-pine-800', b.dataset.role === r));
    buttons.forEach((b) => b.classList.toggle('dark:text-white', b.dataset.role === r));
    buttons.forEach((b) => b.classList.toggle('text-slate-500', b.dataset.role !== r));
    document.getElementById('demoText').textContent = `${DEMO[r][0]} · ${DEMO[r][1]}`;
  }
  buttons.forEach((b) => b.addEventListener('click', () => selectRole(b.dataset.role)));
  selectRole(role);

  const email = document.getElementById('email');
  const password = document.getElementById('password');
  document.getElementById('demoBtn').addEventListener('click', () => {
    email.value = DEMO[role][0];
    password.value = DEMO[role][1];
    gsap.fromTo([email, password], { backgroundColor: 'rgba(249,174,37,.18)' }, { backgroundColor: 'rgba(0,0,0,0)', duration: 1 });
  });
  document.getElementById('togglePw').addEventListener('click', (e) => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    e.currentTarget.innerHTML = `<i data-lucide="${show ? 'eye-off' : 'eye'}" class="h-4 w-4"></i>`;
    lucide.createIcons();
  });

  // ---------- Login ----------
  const form = document.getElementById('loginForm');
  const errBox = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.classList.add('hidden');
    if (!email.value || !password.value) return showError('Please enter your email and password.');
    btn.disabled = true;
    btn.innerHTML = '<svg class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity=".3" stroke-width="3"/><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg> Signing in...';
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.value.trim(), password: password.value, role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      gsap.to('.login-card', { scale: 0.97, opacity: 0, y: -10, duration: 0.35, onComplete: () => (location.href = '/app#/dashboard') });
    } catch (err) {
      showError(err.message);
      btn.disabled = false;
      btn.innerHTML = 'Sign in <i data-lucide="arrow-right"></i>';
      lucide.createIcons();
    }
  });
  function showError(msg) {
    errBox.textContent = msg;
    errBox.classList.remove('hidden');
    gsap.fromTo('.login-card', { x: -8 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
  }
})();
