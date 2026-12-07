/**
 * pages/fees.js
 *  - Admin: fee structure, payments register, due list, record counter payment
 *  - Student: fee account, online payment through the mock gateway "CampusPay", receipts
 */
import { api, qs } from '../core/api.js';
import { state, getCourses, courseOptions } from '../core/state.js';
import { pageHeader, tableHTML, formModal, modal, toast, esc, inr, avatar, icons, fmtDate, fmtDateTime, debounce, semesterOptions, download, kpi, countUp, reveal, statusBadge, emptyState, confirmDialog } from '../core/ui.js';

const openReceipt = (no) => window.open('/print/receipt/' + encodeURIComponent(no), '_blank');

export default {
  async render(view, params) {
    if (state.user.role === 'student') return studentFees(view);
    const tab = params[0] || 'payments';
    view.innerHTML = `${pageHeader('Fees', 'Fee structure, collections and dues. Every payment generates a printable receipt.', `<button id="exp" class="btn-ghost"><i data-lucide="download"></i>Export</button><button id="rec" class="btn-primary"><i data-lucide="indian-rupee"></i>Record payment</button>`)}
      <div id="kpis" class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"></div>
      <div class="tabs mb-5">${[['payments', 'Payments'], ['dues', 'Due list'], ['structure', 'Fee structure']].map(([k, l]) => `<a href="#/fees/${k}" class="tab ${tab === k ? 'active' : ''}">${l}</a>`).join('')}</div>
      <div id="tabBody"></div>`;
    icons();
    const [stats, dues] = await Promise.all([api('/fees/stats'), api('/fees/dues')]);
    const online = stats.by_method.filter((m) => m.method !== 'Cash' && m.method !== 'Cheque').reduce((a, m) => a + m.amount, 0);
    document.getElementById('kpis').innerHTML = [
      kpi({ label: 'Total collected', value: stats.collected, prefix: '₹', icon: 'wallet', caption: `${stats.by_method.reduce((a, m) => a + m.count, 0)} receipts` }),
      kpi({ label: 'Collected online', value: online, prefix: '₹', icon: 'smartphone', tone: 'sky', caption: `${Math.round((online / stats.collected) * 100)}% via UPI / cards / net banking` }),
      kpi({ label: 'Outstanding (current sem)', value: dues.total_due, prefix: '₹', icon: 'hourglass', tone: 'coral', caption: `${dues.data.length} students have a balance` }),
      kpi({ label: 'Top payment mode', value: stats.by_method[0]?.count || 0, icon: 'badge-indian-rupee', tone: 'marigold', caption: `${esc(stats.by_method[0]?.method || '—')} transactions` }),
    ].join('');
    icons(); countUp(view); reveal(view);
    document.getElementById('rec').onclick = () => recordPayment();
    document.getElementById('exp').onclick = () => download(`/api/reports/${tab === 'dues' ? 'dues' : 'payments'}.csv`);
    const body = document.getElementById('tabBody');
    if (tab === 'dues') return dueList(body);
    if (tab === 'structure') return structure(body);
    return payments(body);
  },
};

// ---------------------------------------------------------------- admin tabs
async function payments(el) {
  const f = { q: '', method: '', from: '', to: '' };
  el.innerHTML = `<div class="card"><div class="flex flex-wrap items-center gap-3 border-b border-paper-200 p-4 dark:border-night-700">
      <div class="relative min-w-[220px] flex-1"><i data-lucide="search" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"></i><input id="q" class="input pl-9" placeholder="Search name, enrollment, receipt or transaction id"/></div>
      <select id="m" class="input w-auto"><option value="">All modes</option>${['UPI', 'Debit Card', 'Credit Card', 'Net Banking', 'Cash', 'Cheque'].map((m) => `<option>${m}</option>`).join('')}</select>
      <input id="from" type="date" class="input w-auto"/><input id="to" type="date" class="input w-auto"/>
      <span id="sum" class="ml-auto text-sm font-semibold"></span></div><div id="tbl"></div></div>`;
  icons();
  const load = async () => {
    const res = await api('/fees/payments' + qs(f));
    document.getElementById('sum').textContent = `${res.data.length} receipts · ${inr(res.total_amount)}`;
    document.getElementById('tbl').innerHTML = tableHTML([
      { label: 'Receipt', render: (p) => `<span class="font-mono text-xs font-semibold">${esc(p.receipt_no)}</span>` },
      { label: 'Student', render: (p) => `<div class="flex items-center gap-3">${avatar(p.name, 'h-8 w-8 text-[11px]')}<div><p class="font-semibold">${esc(p.name)}</p><p class="font-mono text-[11px] muted">${esc(p.enrollment_no)} · ${esc(p.course_code)}</p></div></div>` },
      { label: 'Sem', render: (p) => p.semester },
      { label: 'Amount', render: (p) => `<b>${inr(p.amount)}</b>` },
      { label: 'Mode', render: (p) => `<span class="${p.method === 'Cash' ? 'badge-gray' : 'badge-blue'}">${esc(p.method)}</span>` },
      { label: 'Date', render: (p) => `<span class="text-xs">${fmtDateTime(p.paid_at)}</span>` },
      { label: '', class: 'text-right', render: (p) => `<button class="btn-ghost btn-sm" data-r="${esc(p.receipt_no)}"><i data-lucide="printer"></i>Receipt</button>` },
    ], res.data);
    icons();
    el.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => openReceipt(b.dataset.r)));
  };
  el.querySelector('#q').addEventListener('input', debounce((e) => { f.q = e.target.value; load(); }));
  el.querySelector('#m').onchange = (e) => { f.method = e.target.value; load(); };
  el.querySelector('#from').onchange = (e) => { f.from = e.target.value; load(); };
  el.querySelector('#to').onchange = (e) => { f.to = e.target.value; load(); };
  load();
}

async function dueList(el) {
  const courses = await getCourses();
  const f = { course_id: '', semester: '' };
  el.innerHTML = `<div class="card"><div class="flex flex-wrap items-center gap-3 border-b border-paper-200 p-4 dark:border-night-700">
    <h3 class="card-title mr-auto">Students with pending fee</h3>
    <select id="c" class="input w-auto"><option value="">All courses</option>${courses.map((c) => `<option value="${c.id}">${c.code}</option>`).join('')}</select>
    <select id="s" class="input w-auto"><option value="">All semesters</option>${semesterOptions(6).map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}</select>
    <span id="tot" class="badge-red"></span></div><div id="tbl"></div></div>`;
  const load = async () => {
    const res = await api('/fees/dues' + qs(f));
    document.getElementById('tot').textContent = `${inr(res.total_due)} due`;
    document.getElementById('tbl').innerHTML = tableHTML([
      { label: 'Student', render: (r) => `<div class="flex items-center gap-3">${avatar(r.name, 'h-8 w-8 text-[11px]')}<div><p class="font-semibold">${esc(r.name)}</p><p class="font-mono text-[11px] muted">${esc(r.enrollment_no)}</p></div></div>` },
      { label: 'Class', render: (r) => `${esc(r.course_code)} · Sem ${r.semester}` },
      { label: 'Total fee', render: (r) => inr(r.total) },
      { label: 'Paid', render: (r) => inr(r.paid) },
      { label: 'Balance', render: (r) => `<b class="text-coral-500">${inr(r.balance)}</b>` },
      { label: 'Status', render: (r) => (r.paid ? '<span class="badge-amber">Partial</span>' : '<span class="badge-red">Unpaid</span>') },
      { label: 'Due date', render: (r) => `<span class="text-xs">${fmtDate(r.due_date)}</span>` },
      { label: '', class: 'text-right', render: (r) => `<button class="btn-primary btn-sm" data-collect="${r.id}"><i data-lucide="indian-rupee"></i>Collect</button>` },
    ], res.data, { empty: 'No pending dues', emptyIcon: 'party-popper' });
    icons();
    el.querySelectorAll('[data-collect]').forEach((b) => (b.onclick = () => recordPayment(Number(b.dataset.collect), load)));
  };
  el.querySelector('#c').onchange = (e) => { f.course_id = e.target.value; load(); };
  el.querySelector('#s').onchange = (e) => { f.semester = e.target.value; load(); };
  load();
}

async function structure(el) {
  const courses = await getCourses();
  const fields = [
    { name: 'course_id', label: 'Course', type: 'select', required: true, options: courseOptions(courses) },
    { name: 'semester', label: 'Semester', type: 'select', required: true, options: semesterOptions(6) },
    { name: 'tuition_fee', label: 'Tuition fee (₹)', type: 'number', required: true },
    { name: 'exam_fee', label: 'Examination fee (₹)', type: 'number' },
    { name: 'library_fee', label: 'Library fee (₹)', type: 'number' },
    { name: 'other_fee', label: 'Development & other (₹)', type: 'number' },
    { name: 'due_date', label: 'Last date', type: 'date' },
  ];
  const load = async () => {
    const rows = (await api('/fees/structures')).data;
    el.innerHTML = `<div class="card"><div class="flex items-center justify-between border-b border-paper-200 p-4 dark:border-night-700"><h3 class="card-title">Semester-wise fee structure</h3><button id="addFs" class="btn-ghost btn-sm"><i data-lucide="plus"></i>Add</button></div>
      ${tableHTML([
        { label: 'Course', render: (r) => `<span class="badge-green">${esc(r.course_code)}</span>` },
        { label: 'Semester', key: 'semester' },
        { label: 'Tuition', render: (r) => inr(r.tuition_fee) },
        { label: 'Exam', render: (r) => inr(r.exam_fee) },
        { label: 'Library', render: (r) => inr(r.library_fee) },
        { label: 'Other', render: (r) => inr(r.other_fee) },
        { label: 'Total', render: (r) => `<b>${inr(r.total)}</b>` },
        { label: 'Last date', render: (r) => fmtDate(r.due_date) },
        { label: '', class: 'text-right', render: (r) => `<button class="icon-btn" data-e="${r.id}"><i data-lucide="pencil"></i></button><button class="icon-btn hover:!text-coral-500" data-d="${r.id}"><i data-lucide="trash-2"></i></button>` },
      ], rows)}</div>`;
    icons();
    el.querySelector('#addFs').onclick = () => formModal({ title: 'Add fee structure', fields, onSubmit: async (v) => { await api('/fees/structures', { method: 'POST', body: v }); toast('Fee structure added'); load(); } });
    el.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => { const r = rows.find((x) => x.id === Number(b.dataset.e)); formModal({ title: `Edit fee · ${r.course_code} Sem ${r.semester}`, fields, values: r, onSubmit: async (v) => { await api('/fees/structures/' + r.id, { method: 'PUT', body: v }); toast('Fee structure updated'); load(); } }); }));
    el.querySelectorAll('[data-d]').forEach((b) => (b.onclick = async () => { if (await confirmDialog('Delete this fee structure?')) { try { await api('/fees/structures/' + b.dataset.d, { method: 'DELETE' }); toast('Deleted'); load(); } catch (e) { toast(e.message, 'error'); } } }));
  };
  load();
}

/** Counter payment: find student -> choose semester fee -> amount & mode */
async function recordPayment(studentId, after) {
  const m = modal({ title: 'Record fee payment', size: 'max-w-xl', body: `
    <label class="label">Find student</label>
    <div class="relative"><i data-lucide="search" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"></i><input id="find" class="input pl-9" placeholder="Type enrollment no. or name"/></div>
    <div id="hits" class="mt-2 space-y-1"></div><div id="acc" class="mt-4"></div>` });
  icons();
  const showAccount = async (id) => {
    const acc = await api('/fees/student/' + id);
    const open = acc.fees.filter((f) => f.balance > 0);
    m.body.querySelector('#hits').innerHTML = '';
    m.body.querySelector('#acc').innerHTML = `<div class="flex items-center gap-3 rounded-xl bg-paper-100 p-3 dark:bg-night-700">${avatar(acc.student.name)}<div><p class="font-semibold">${esc(acc.student.name)}</p><p class="font-mono text-xs muted">${esc(acc.student.enrollment_no)} · ${esc(acc.student.course_code)} Sem ${acc.student.semester}</p></div><span class="ml-auto ${acc.total_due ? 'badge-red' : 'badge-green'}">${acc.total_due ? inr(acc.total_due) + ' due' : 'No dues'}</span></div>
      ${open.length ? `<form class="mt-4 grid grid-cols-2 gap-4"><div class="col-span-2"><label class="label">Fee for</label><select name="fee" class="input">${open.map((f) => `<option value="${f.id}" data-bal="${f.balance}">Semester ${f.semester} — balance ${inr(f.balance)}</option>`).join('')}</select></div>
        <div><label class="label">Amount (₹)</label><input name="amount" type="number" class="input" value="${open[0].balance}"/></div>
        <div><label class="label">Mode</label><select name="method" class="input">${['Cash', 'Cheque', 'Demand Draft', 'UPI', 'Debit Card'].map((x) => `<option>${x}</option>`).join('')}</select></div>
        <div class="col-span-2"><label class="label">Remarks</label><input name="remarks" class="input" placeholder="e.g. Cheque no. 004512, SBI"/></div>
        <button class="btn-primary col-span-2" type="submit"><i data-lucide="check"></i>Save & generate receipt</button></form>` : emptyState('This student has no pending fee.', 'party-popper')}`;
    icons();
    const form = m.body.querySelector('form');
    if (!form) return;
    form.fee.onchange = () => (form.amount.value = form.fee.selectedOptions[0].dataset.bal);
    form.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api('/fees/payments', { method: 'POST', body: { student_id: id, fee_structure_id: form.fee.value, amount: form.amount.value, method: form.method.value, remarks: form.remarks.value } });
        toast(`Payment saved · ${r.receipt_no}`); m.close(); openReceipt(r.receipt_no); after && after();
      } catch (err) { toast(err.message, 'error'); }
    };
  };
  m.body.querySelector('#find').addEventListener('input', debounce(async (e) => {
    if (e.target.value.length < 2) return;
    const res = await api('/students' + qs({ q: e.target.value, limit: 6 }));
    m.body.querySelector('#hits').innerHTML = res.data.map((s) => `<button class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-paper-100 dark:hover:bg-night-700" data-id="${s.id}">${avatar(s.name, 'h-8 w-8 text-[11px]')}<span class="text-sm"><b>${esc(s.name)}</b> <span class="font-mono text-xs muted">${esc(s.enrollment_no)}</span></span></button>`).join('') || '<p class="text-sm muted">No match</p>';
    m.body.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => showAccount(b.dataset.id)));
  }));
  if (studentId) showAccount(studentId);
}

// ---------------------------------------------------------------- student
async function studentFees(view) {
  const d = await api('/fees/my');
  const paidTotal = d.payments.filter((p) => p.status === 'Success').reduce((a, p) => a + p.amount, 0);
  view.innerHTML = `${pageHeader('Fees & Payments', `${esc(d.student.course_code)} · Semester ${d.student.semester} · ${esc(d.student.enrollment_no)}`)}
    <div class="grid gap-4 sm:grid-cols-3">
      ${kpi({ label: 'Total due', value: d.total_due, prefix: '₹', icon: 'hourglass', tone: d.total_due ? 'coral' : 'pine', caption: d.total_due ? 'Pay before the last date to avoid fine' : 'Nothing to pay. Great!' })}
      ${kpi({ label: 'Paid so far', value: paidTotal, prefix: '₹', icon: 'badge-check', caption: `${d.payments.length} receipts` })}
      ${kpi({ label: 'Current semester fee', value: d.fees[d.fees.length - 1]?.total || 0, prefix: '₹', icon: 'receipt-indian-rupee', tone: 'marigold', caption: `Last date ${fmtDate(d.fees[d.fees.length - 1]?.due_date)}` })}
    </div>
    <div class="mt-6 grid gap-4 xl:grid-cols-5">
      <div class="xl:col-span-3"><h3 class="mb-3 font-display text-xl font-semibold">Semester fees</h3><div class="space-y-3">${d.fees.slice().reverse().map((f) => `
        <div class="card card-pad reveal flex flex-wrap items-center gap-4">
          <div class="flex h-12 w-12 items-center justify-center rounded-xl ${f.balance ? 'bg-marigold-50 text-marigold-600 dark:bg-marigold-700/20' : 'bg-pine-50 text-pine-600 dark:bg-pine-900/40'} font-display text-xl font-semibold">${f.semester}</div>
          <div class="min-w-[160px] flex-1"><p class="font-semibold">Semester ${f.semester} fee</p><p class="text-xs muted">Tuition ${inr(f.tuition_fee)} · Exam ${inr(f.exam_fee)} · Library ${inr(f.library_fee)} · Other ${inr(f.other_fee)}</p>
            <div class="mt-2 h-1.5 w-full max-w-xs rounded-full bg-paper-200 dark:bg-night-700"><div class="h-1.5 rounded-full ${f.balance ? 'bg-marigold-400' : 'bg-pine-500'}" style="width:${(f.paid / f.total) * 100}%"></div></div></div>
          <div class="text-right"><p class="text-xs muted">Paid ${inr(f.paid)} of ${inr(f.total)}</p><p class="text-lg font-bold ${f.balance ? 'text-coral-500' : 'text-pine-600'}">${f.balance ? inr(f.balance) + ' due' : 'Cleared'}</p></div>
          ${f.balance ? `<button class="btn-accent" data-pay="${f.id}" data-bal="${f.balance}" data-sem="${f.semester}"><i data-lucide="credit-card"></i>Pay now</button>` : '<span class="badge-green"><i data-lucide="check" class="h-3 w-3"></i>Paid</span>'}
        </div>`).join('')}</div></div>
      <div class="card xl:col-span-2 self-start"><h3 class="card-title px-6 pt-5">Payment history</h3>
        <ul class="divide-y divide-paper-200 px-6 py-2 dark:divide-night-700">${d.payments.length ? d.payments.map((p) => `<li class="flex items-center gap-3 py-3"><span class="flex h-9 w-9 items-center justify-center rounded-lg bg-pine-50 text-pine-600 dark:bg-pine-900/40"><i data-lucide="receipt" class="h-4 w-4"></i></span>
          <div class="min-w-0 flex-1"><p class="text-sm font-semibold">${inr(p.amount)} <span class="text-xs font-normal muted">· Sem ${p.semester} · ${esc(p.method)}</span></p><p class="font-mono text-[11px] muted">${esc(p.receipt_no)} · ${fmtDate(p.paid_at)}</p></div>
          <button class="icon-btn" data-r="${esc(p.receipt_no)}" title="Download receipt"><i data-lucide="download"></i></button></li>`).join('') : '<li class="py-8 text-center text-sm muted">No payments yet</li>'}</ul></div>
    </div>`;
  icons(); countUp(view); reveal(view);
  view.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => openReceipt(b.dataset.r)));
  view.querySelectorAll('[data-pay]').forEach((b) => (b.onclick = () => payFlow(Number(b.dataset.pay), Number(b.dataset.bal), b.dataset.sem, () => studentFees(view))));
}

/** Mock payment gateway (CampusPay) */
function payFlow(feeId, balance, sem, done) {
  const m = modal({ title: '<span class="flex items-center gap-2"><i data-lucide="shield-check" class="h-4 w-4 text-pine-600"></i>CampusPay · Secure checkout</span>', size: 'max-w-3xl', body: `
    <div class="grid gap-6 md:grid-cols-[.85fr_1.15fr]">
      <div class="relative overflow-hidden rounded-2xl bg-pine-900 p-5 text-white"><div class="absolute inset-0 bg-grid opacity-20"></div><div class="relative">
        <p class="text-xs uppercase tracking-widest text-pine-200/70">Paying to</p><p class="mt-1 font-semibold">Avviare Educational Hub</p>
        <p class="mt-5 text-xs uppercase tracking-widest text-pine-200/70">For</p><p class="font-semibold">Semester ${sem} fee · ${esc(state.user.enrollment_no)}</p>
        <label class="mt-5 block text-xs uppercase tracking-widest text-pine-200/70">Amount (₹)</label>
        <input id="amt" type="number" min="1" max="${balance}" value="${balance}" class="mt-1 w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 font-display text-2xl font-semibold text-white outline-none focus:border-marigold-300"/>
        <p class="mt-1 text-[11px] text-pine-100/60">Balance ${inr(balance)} · part payment allowed</p>
        <div class="mt-6 flex items-center gap-2 text-[11px] text-pine-100/70"><i data-lucide="lock" class="h-3.5 w-3.5"></i>256-bit encrypted · Demo gateway</div></div></div>
      <div id="payPane">
        <div class="tabs w-full"><button class="tab active flex-1" data-m="Debit Card">Card</button><button class="tab flex-1" data-m="UPI">UPI</button><button class="tab flex-1" data-m="Net Banking">Net banking</button></div>
        <div id="methodBody" class="mt-4"></div>
        <button id="payBtn" class="btn-accent mt-5 w-full py-3 text-[15px]"><i data-lucide="lock"></i>Pay <span id="payAmt">${inr(balance)}</span></button>
        <p class="mt-3 text-center text-[11px] muted">Test: card 4000 0000 0000 0002 or UPI <span class="font-mono">fail@upi</span> simulates a failed payment.</p>
      </div>
    </div>` });
  let method = 'Debit Card';
  const bodies = {
    'Debit Card': `<div class="space-y-3"><div><label class="label">Card number</label><input id="card" class="input font-mono tracking-wider" maxlength="19" placeholder="4111 1111 1111 1111" value="4111 1111 1111 1111"/></div>
      <div class="grid grid-cols-2 gap-3"><div><label class="label">Expiry</label><input class="input font-mono" placeholder="MM/YY" value="08/29"/></div><div><label class="label">CVV</label><input class="input font-mono" type="password" maxlength="3" value="123"/></div></div>
      <div><label class="label">Name on card</label><input class="input" value="${esc(state.user.name)}"/></div></div>`,
    UPI: `<div><label class="label">UPI ID</label><input id="upi" class="input font-mono" placeholder="yourname@okaxis" value="${esc(state.user.name.split(' ')[0].toLowerCase())}@okhdfcbank"/><p class="mt-2 text-xs muted">You will get a collect request in your UPI app (simulated).</p>
      <div class="mt-4 flex gap-2">${['GPay', 'PhonePe', 'Paytm', 'BHIM'].map((a) => `<span class="badge-gray">${a}</span>`).join('')}</div></div>`,
    'Net Banking': `<div><label class="label">Select bank</label><div class="grid grid-cols-2 gap-2">${['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Punjab National Bank', 'Axis Bank', 'Bank of Baroda'].map((b, i) => `<label class="flex cursor-pointer items-center gap-2 rounded-xl border border-paper-300 p-3 text-sm has-[:checked]:border-pine-500 has-[:checked]:bg-pine-50 dark:border-night-600 dark:has-[:checked]:bg-pine-900/30"><input type="radio" name="bank" value="${b}" ${i === 0 ? 'checked' : ''} class="accent-pine-600"/>${b}</label>`).join('')}</div></div>`,
  };
  const paint = () => { m.body.querySelector('#methodBody').innerHTML = bodies[method]; const c = m.body.querySelector('#card'); if (c) c.oninput = () => (c.value = c.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim()); };
  paint(); icons();
  m.body.querySelectorAll('[data-m]').forEach((t) => (t.onclick = () => { m.body.querySelectorAll('[data-m]').forEach((x) => x.classList.remove('active')); t.classList.add('active'); method = t.dataset.m; paint(); }));
  const amt = m.body.querySelector('#amt');
  amt.oninput = () => (m.body.querySelector('#payAmt').textContent = inr(amt.value));
  m.body.querySelector('#payBtn').onclick = async () => {
    const payload = { method };
    if (method === 'Debit Card') payload.card_number = m.body.querySelector('#card').value;
    if (method === 'UPI') payload.upi_id = m.body.querySelector('#upi').value.trim();
    if (method === 'Net Banking') payload.bank = m.body.querySelector('input[name=bank]:checked')?.value;
    let order;
    try { order = await api('/fees/checkout', { method: 'POST', body: { fee_structure_id: feeId, amount: amt.value } }); } catch (e) { return toast(e.message, 'error'); }
    const pane = m.body.querySelector('#payPane');
    pane.innerHTML = `<div class="flex h-full min-h-[300px] flex-col items-center justify-center text-center"><svg class="h-14 w-14 animate-spin text-pine-600" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity=".2" stroke-width="2.5"/><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>
      <p class="mt-5 font-semibold">Processing payment...</p><p class="mt-1 font-mono text-xs muted">${esc(order.order_id)}</p><p class="mt-3 text-xs muted">Please do not close this window.</p></div>`;
    await new Promise((r) => setTimeout(r, 1600));
    try {
      const r = await api(`/fees/checkout/${order.order_id}/confirm`, { method: 'POST', body: payload });
      pane.innerHTML = `<div class="flex min-h-[300px] flex-col items-center justify-center text-center">
        <svg viewBox="0 0 52 52" class="h-20 w-20"><circle cx="26" cy="26" r="24" fill="none" stroke="#1E8A79" stroke-width="3" class="ok-c"/><path fill="none" stroke="#1E8A79" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="M15 27l7 7 15-16" class="ok-t"/></svg>
        <p class="mt-4 font-display text-2xl font-semibold">Payment successful</p><p class="mt-1 text-sm muted">${inr(r.amount)} received · ${esc(r.transaction_id)}</p>
        <p class="mt-1 font-mono text-xs text-pine-700 dark:text-pine-300">${esc(r.receipt_no)}</p>
        <div class="mt-6 flex gap-2"><button class="btn-primary" id="rcpt"><i data-lucide="printer"></i>Download receipt</button><button class="btn-ghost" id="closeOk">Done</button></div></div>`;
      icons();
      ['.ok-c', '.ok-t'].forEach((s, i) => { const p = pane.querySelector(s); const L = p.getTotalLength(); gsap.fromTo(p, { strokeDasharray: L, strokeDashoffset: L }, { strokeDashoffset: 0, duration: 0.6, delay: i * 0.45, ease: 'power2.out' }); });
      pane.querySelector('#rcpt').onclick = () => openReceipt(r.receipt_no);
      pane.querySelector('#closeOk').onclick = () => { m.close(); done(); };
      toast('Fee paid successfully');
    } catch (err) {
      pane.innerHTML = `<div class="flex min-h-[300px] flex-col items-center justify-center text-center"><span class="flex h-16 w-16 items-center justify-center rounded-full bg-coral-50 text-coral-500 dark:bg-coral-500/15"><i data-lucide="x" class="h-8 w-8"></i></span>
        <p class="mt-4 font-display text-2xl font-semibold">Payment failed</p><p class="mt-1 max-w-xs text-sm muted">${esc(err.message)}</p><button class="btn-ghost mt-6" id="retry">Try again</button></div>`;
      icons(); gsap.fromTo(pane.firstElementChild, { x: -10 }, { x: 0, duration: 0.5, ease: 'elastic.out(1,0.3)' });
      pane.querySelector('#retry').onclick = () => { m.close(); payFlow(feeId, balance, sem, done); };
    }
  };
}
