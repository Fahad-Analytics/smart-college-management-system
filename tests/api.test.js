/**
 * tests/api.test.js - automated end-to-end test of the REST API.
 * Starts the server on a separate test database, runs every main flow and
 * prints a PASS / FAIL table.   Run with:  npm test
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = 3101;
const BASE = `http://localhost:${PORT}`;
const DB_FILE = path.join(os.tmpdir(), 'scms_test.db');
for (const f of [DB_FILE, DB_FILE + '-wal', DB_FILE + '-shm']) if (fs.existsSync(f)) fs.unlinkSync(f);

const results = [];
let n = 0;
async function check(id, module, description, fn) {
  n++;
  try {
    const detail = await fn();
    results.push({ id, module, description, result: 'PASS', detail: detail || '' });
  } catch (e) {
    results.push({ id, module, description, result: 'FAIL', detail: e.message });
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

/** Minimal API client that keeps the login cookie like a browser. */
function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data };
  };
}

async function main() {
  const server = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DB_FILE, NODE_ENV: 'test' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/health'); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

  const admin = client(), teacher = client(), student = client(), guest = client();

  // ---------------- Authentication ----------------
  await check('TC01', 'Login', 'Admin logs in with correct email and password', async () => { const r = await admin('POST', '/api/auth/login', { email: 'admin@college.edu', password: 'Admin@123', role: 'admin' }); assert(r.status === 200 && r.data.user.role === 'admin', r.status); return 'HTTP 200, cookie set'; });
  await check('TC02', 'Login', 'Login fails with wrong password', async () => { const r = await guest('POST', '/api/auth/login', { email: 'admin@college.edu', password: 'wrong123' }); assert(r.status === 401, r.status); return r.data.error; });
  await check('TC03', 'Login', 'Login with empty fields is rejected', async () => { const r = await guest('POST', '/api/auth/login', { email: '', password: '' }); assert(r.status === 400, r.status); return r.data.error; });
  await check('TC04', 'Login', 'Student account cannot log in through the Admin tab', async () => { const r = await guest('POST', '/api/auth/login', { email: 'student@college.edu', password: 'Student@123', role: 'admin' }); assert(r.status === 403, r.status); return r.data.error; });
  await check('TC05', 'Login', 'Teacher and student log in successfully', async () => {
    const a = await teacher('POST', '/api/auth/login', { email: 'teacher@college.edu', password: 'Teacher@123' });
    const b = await student('POST', '/api/auth/login', { email: 'student@college.edu', password: 'Student@123' });
    assert(a.status === 200 && b.status === 200, `${a.status}/${b.status}`); return 'both HTTP 200';
  });
  await check('TC06', 'Security', 'API without login returns 401', async () => { const r = await guest('GET', '/api/students'); assert(r.status === 401, r.status); return r.data.error; });
  await check('TC07', 'Security', 'Student cannot open admin-only student list (role check)', async () => { const r = await student('GET', '/api/students'); assert(r.status === 403, r.status); return r.data.error; });
  await check('TC08', 'Security', 'Passwords are stored as bcrypt hashes', async () => {
    const db = require('better-sqlite3')(DB_FILE, { readonly: true });
    const h = db.prepare("SELECT password_hash FROM users WHERE email='admin@college.edu'").get().password_hash; db.close();
    assert(h.startsWith('$2') && h.length === 60, h); return h.slice(0, 7) + '... (60 chars)';
  });

  // ---------------- Dashboards ----------------
  await check('TC09', 'Dashboard', 'Admin dashboard returns counts and chart data', async () => { const r = await admin('GET', '/api/dashboard/admin'); assert(r.status === 200 && r.data.counts.students > 0 && r.data.charts.by_course.length, r.status); return `${r.data.counts.students} students, ${r.data.counts.teachers} teachers`; });
  await check('TC10', 'Dashboard', 'Student dashboard shows own attendance and dues', async () => { const r = await student('GET', '/api/dashboard/student'); assert(r.status === 200 && r.data.attendance.subjects.length, r.status); return `attendance ${r.data.attendance.overall}%, due ₹${r.data.fees.total_due}`; });

  // ---------------- Students ----------------
  const courses = (await admin('GET', '/api/courses')).data.data;
  const bca = courses.find((c) => c.code === 'BCA');
  let newId;
  const newStudent = { name: 'Test Student', email: 'test.student@student.college.edu', enrollment_no: 'GU26BCA999', course_id: bca.id, semester: 1, gender: 'Female', phone: '9876543210', city: 'Noida' };
  await check('TC11', 'Students', 'Admin adds a new student (login created automatically)', async () => { const r = await admin('POST', '/api/students', newStudent); assert(r.status === 201, JSON.stringify(r.data)); newId = r.data.id; return 'HTTP 201, id ' + newId; });
  await check('TC12', 'Students', 'Duplicate enrollment number is rejected', async () => { const r = await admin('POST', '/api/students', { ...newStudent, email: 'other@x.com' }); assert(r.status === 400, r.status); return r.data.error; });
  await check('TC13', 'Students', 'Invalid email / phone is rejected', async () => { const r = await admin('POST', '/api/students', { ...newStudent, email: 'abc', enrollment_no: 'X1' }); assert(r.status === 400, r.status); return r.data.error; });
  await check('TC14', 'Students', 'Search by name and filter by course + semester', async () => { const r = await admin('GET', `/api/students?q=Test%20Student&course_id=${bca.id}&semester=1`); assert(r.data.total === 1, r.data.total); return '1 match'; });
  await check('TC15', 'Students', 'New student can log in with default password', async () => { const c = client(); const r = await c('POST', '/api/auth/login', { email: newStudent.email, password: 'Student@123' }); assert(r.status === 200, r.status); return 'HTTP 200'; });
  await check('TC16', 'Students', 'Admin updates the student semester', async () => { const r = await admin('PUT', '/api/students/' + newId, { ...newStudent, semester: 2 }); const g = await admin('GET', '/api/students/' + newId); assert(r.status === 200 && g.data.data.semester === 2, r.status); return 'semester now 2'; });
  await check('TC17', 'Students', 'Admin deletes the student', async () => { const r = await admin('DELETE', '/api/students/' + newId); const g = await admin('GET', '/api/students/' + newId); assert(r.status === 200 && g.status === 404, g.status); return 'record removed'; });

  // ---------------- Teachers / courses ----------------
  await check('TC18', 'Teachers', 'Admin adds a teacher', async () => { const r = await admin('POST', '/api/teachers', { name: 'Mr. Test Teacher', email: 'test.teacher@college.edu', employee_id: 'EMP999', department: 'CS & IT', designation: 'Assistant Professor' }); assert(r.status === 201, JSON.stringify(r.data)); return 'HTTP 201'; });
  await check('TC19', 'Courses', 'Admin creates a subject for a course', async () => { const r = await admin('POST', '/api/subjects', { code: 'BCA599', name: 'Test Elective', course_id: bca.id, semester: 5, credits: 2 }); assert(r.status === 201, r.status); return 'HTTP 201'; });
  await check('TC20', 'Courses', 'Course with enrolled students cannot be deleted', async () => { const r = await admin('DELETE', '/api/courses/' + bca.id); assert(r.status === 400, r.status); return r.data.error; });

  // ---------------- Attendance ----------------
  const mySubs = (await teacher('GET', '/api/subjects?mine=1')).data.data.filter((s) => s.student_count > 0);
  const sub = mySubs[0];
  const today = new Date().toISOString().slice(0, 10);
  let sheet;
  await check('TC21', 'Attendance', 'Teacher opens attendance sheet of own subject', async () => { const r = await teacher('GET', `/api/attendance/sheet?subject_id=${sub.id}&date=${today}`); sheet = r.data; assert(r.status === 200 && r.data.students.length > 0, r.status); return `${sub.code}: ${r.data.students.length} students`; });
  await check('TC22', 'Attendance', 'Teacher marks attendance (P/A/L) and it is saved', async () => {
    const recs = sheet.students.map((s, i) => ({ student_id: s.student_id, status: i === 0 ? 'A' : i === 1 ? 'L' : 'P' }));
    const r = await teacher('POST', '/api/attendance', { subject_id: sub.id, date: today, records: recs });
    const again = await teacher('GET', `/api/attendance/sheet?subject_id=${sub.id}&date=${today}`);
    assert(r.status === 200 && again.data.already_marked && again.data.students[0].status === 'A', r.status); return r.data.message;
  });
  await check('TC23', 'Attendance', 'Attendance for a future date is rejected', async () => { const r = await teacher('POST', '/api/attendance', { subject_id: sub.id, date: '2099-01-01', records: [{ student_id: 1, status: 'P' }] }); assert(r.status === 400, r.status); return r.data.error; });
  await check('TC24', 'Attendance', 'Teacher cannot mark attendance for another teacher\'s subject', async () => {
    const other = (await admin('GET', '/api/subjects')).data.data.find((s) => s.teacher_name && s.teacher_name !== 'Dr. Neha Sharma' && s.student_count > 0);
    const r = await teacher('GET', `/api/attendance/sheet?subject_id=${other.id}`); assert(r.status === 403, r.status); return r.data.error;
  });
  await check('TC25', 'Attendance', 'Student sees subject-wise percentage', async () => { const r = await student('GET', '/api/attendance/my'); assert(r.status === 200 && r.data.subjects.every((s) => s.percentage >= 0 && s.percentage <= 100), r.status); return `overall ${r.data.overall}%`; });
  await check('TC26', 'Attendance', 'Low attendance list contains only students below 75%', async () => { const r = await admin('GET', '/api/attendance/low'); assert(r.data.data.length > 0 && r.data.data.every((s) => s.percentage < 75), r.data.data.length); return `${r.data.data.length} students flagged`; });

  // ---------------- Fees ----------------
  const acc = (await student('GET', '/api/fees/my')).data;
  const due = acc.fees.find((f) => f.balance > 0);
  await check('TC27', 'Fees', 'Payment more than the balance is rejected', async () => { const r = await student('POST', '/api/fees/checkout', { fee_structure_id: due.id, amount: due.balance + 1 }); assert(r.status === 400, r.status); return r.data.error; });
  let receipt;
  await check('TC28', 'Fees', 'Online payment through mock gateway (UPI) succeeds', async () => {
    const o = await student('POST', '/api/fees/checkout', { fee_structure_id: due.id, amount: 5000 });
    const r = await student('POST', `/api/fees/checkout/${o.data.order_id}/confirm`, { method: 'UPI', upi_id: 'aarav@okhdfcbank' });
    assert(r.status === 200 && r.data.status === 'Success', JSON.stringify(r.data)); receipt = r.data.receipt_no; return `${r.data.receipt_no}, ${r.data.transaction_id}`;
  });
  await check('TC29', 'Fees', 'Test card 4000 0000 0000 0002 simulates failed payment', async () => {
    const o = await student('POST', '/api/fees/checkout', { fee_structure_id: due.id, amount: 1000 });
    const r = await student('POST', `/api/fees/checkout/${o.data.order_id}/confirm`, { method: 'Debit Card', card_number: '4000 0000 0000 0002' });
    assert(r.status === 402 && r.data.status === 'Failed', r.status); return r.data.error;
  });
  await check('TC30', 'Fees', 'Balance reduces after payment', async () => { const a2 = (await student('GET', '/api/fees/my')).data; const f = a2.fees.find((x) => x.id === due.id); assert(f.balance === due.balance - 5000, f.balance); return `₹${due.balance} → ₹${f.balance}`; });
  await check('TC31', 'Fees', 'Printable receipt opens for the student', async () => { const r = await student('GET', '/print/receipt/' + receipt); assert(r.status === 200 && r.data.includes('FEE RECEIPT') && r.data.includes('Rupees Only'), r.status); return 'HTML receipt with amount in words'; });
  await check('TC32', 'Fees', 'Admin records a cash payment from the due list', async () => {
    const d = (await admin('GET', '/api/fees/dues')).data.data[0];
    const r = await admin('POST', '/api/fees/payments', { student_id: d.id, fee_structure_id: d.fee_structure_id, amount: 1000, method: 'Cash' });
    assert(r.status === 201, JSON.stringify(r.data)); return r.data.receipt_no;
  });

  // ---------------- Exams ----------------
  const exams = (await admin('GET', '/api/exams')).data.data;
  const draft = exams.find((e) => !e.is_published && e.course_code === 'BCA' && e.semester === 5);
  const subjects = (await admin('GET', `/api/exams/${draft.id}/subjects`)).data.data;
  const pending = subjects.find((s) => s.entered === 0) || subjects[0];
  await check('TC33', 'Exams', 'Marks above maximum (internal > 30) are rejected', async () => {
    const sh = (await admin('GET', `/api/exams/${draft.id}/sheet?subject_id=${pending.id}`)).data;
    const r = await admin('POST', `/api/exams/${draft.id}/marks`, { subject_id: pending.id, records: [{ student_id: sh.students[0].id, internal_marks: 35, external_marks: 50 }] });
    assert(r.status === 400, r.status); return r.data.error;
  });
  await check('TC34', 'Exams', 'Marks are saved for all subjects of the exam', async () => {
    let total = 0;
    for (const s of subjects) {
      const sh = (await admin('GET', `/api/exams/${draft.id}/sheet?subject_id=${s.id}`)).data;
      const recs = sh.students.map((st, i) => ({ student_id: st.id, internal_marks: st.internal_marks ?? 20 + (i % 10), external_marks: st.external_marks ?? 40 + (i % 30) }));
      const r = await admin('POST', `/api/exams/${draft.id}/marks`, { subject_id: s.id, records: recs }); assert(r.status === 200, r.status); total += recs.length;
    }
    return `${total} mark entries`;
  });
  await check('TC35', 'Exams', 'Grade and SGPA are calculated automatically', async () => {
    const r = (await admin('GET', `/api/exams/${draft.id}/results`)).data;
    const one = (await admin('GET', `/api/exams/${draft.id}/result/${r.data[0].id}`)).data;
    const exp = +(one.subjects.reduce((a, s) => a + s.credits * s.grade_point, 0) / one.credits).toFixed(2);
    assert(one.sgpa === exp && one.subjects.every((s) => s.total === s.internal_marks + s.external_marks), `${one.sgpa} vs ${exp}`); return `SGPA ${one.sgpa}, pass % ${r.stats.pass_percentage}`;
  });
  await check('TC36', 'Exams', 'Unpublished result is hidden from the student', async () => { const r = await student('GET', `/api/exams/${draft.id}/result/${acc.student.id}`); assert(r.status === 403, r.status); return r.data.error; });
  await check('TC37', 'Exams', 'After publishing, student sees result and marksheet', async () => {
    await admin('POST', `/api/exams/${draft.id}/publish`, { publish: true });
    const r = await student('GET', '/api/exams/my-results'); const m = await student('GET', `/print/marksheet/${draft.id}/${acc.student.id}`);
    assert(r.data.data.some((x) => x.exam.id === draft.id) && m.status === 200 && m.data.includes('STATEMENT OF MARKS'), m.status); return `${r.data.data.length} published results`;
  });
  await check('TC38', 'Exams', 'Teacher cannot change marks after publishing', async () => { const r = await teacher('POST', `/api/exams/${draft.id}/marks`, { subject_id: pending.id, records: [] }); assert(r.status === 400 || r.status === 403, r.status); return r.data.error; });

  // ---------------- Notices ----------------
  await check('TC39', 'Notices', 'Admin posts a teachers-only notice', async () => { const r = await admin('POST', '/api/notices', { title: 'Staff meeting test', body: 'Only for teachers', audience: 'teacher' }); assert(r.status === 201, r.status); return 'HTTP 201'; });
  await check('TC40', 'Notices', 'Student does not see the teachers-only notice', async () => { const r = await student('GET', '/api/notices'); assert(!r.data.data.some((x) => x.title === 'Staff meeting test'), 'visible'); const t = await teacher('GET', '/api/notices'); assert(t.data.data.some((x) => x.title === 'Staff meeting test'), 'teacher missing'); return 'audience filter works'; });

  // ---------------- Timetable ----------------
  await check('TC41', 'Timetable', 'Student gets own class timetable', async () => { const r = await student('GET', '/api/timetable'); assert(r.status === 200 && r.data.data.length > 0, r.status); return `${r.data.data.length} periods/week`; });
  await check('TC42', 'Timetable', 'Teacher clash in the same period is blocked', async () => {
    const tt = (await teacher('GET', '/api/timetable')).data.data[0];
    const subs = (await admin('GET', '/api/subjects')).data.data.filter((s) => s.teacher_name === 'Dr. Neha Sharma' && !(s.course_id === tt.course_id && s.semester === tt.semester));
    const r = await admin('POST', '/api/timetable', { course_id: subs[0].course_id, semester: subs[0].semester, day: tt.day, period: tt.period, start_time: tt.start_time, end_time: tt.end_time, subject_id: subs[0].id });
    assert(r.status === 400, r.status); return r.data.error;
  });

  // ---------------- Library ----------------
  const books = (await admin('GET', '/api/library/books')).data.data.filter((b) => b.available_copies > 0);
  await check('TC43', 'Library', 'Admin issues a book using enrollment number', async () => { const r = await admin('POST', '/api/library/issue', { book_id: books[0].id, enrollment_no: 'GU24BCA002' }); assert(r.status === 200, JSON.stringify(r.data)); return r.data.message; });
  await check('TC44', 'Library', 'Same book cannot be issued twice to one student', async () => { const r = await admin('POST', '/api/library/issue', { book_id: books[0].id, enrollment_no: 'GU24BCA002' }); assert(r.status === 400, r.status); return r.data.error; });
  await check('TC45', 'Library', 'Returning an overdue book calculates fine', async () => {
    const iss = (await admin('GET', '/api/library/issues?status=overdue')).data.data[0];
    const r = await admin('POST', '/api/library/return/' + iss.id, { }); assert(r.status === 200 && /fine/i.test(r.data.message), r.data.message); return r.data.message;
  });

  // ---------------- Leave ----------------
  let leaveId;
  await check('TC46', 'Leave', 'Student applies for leave', async () => { const r = await student('POST', '/api/leaves', { leave_type: 'Personal', from_date: '2030-01-10', to_date: '2030-01-11', reason: 'Test' }); leaveId = r.data.id; assert(r.status === 201, r.status); return 'status Pending'; });
  await check('TC47', 'Leave', '"To" date before "From" date is rejected', async () => { const r = await student('POST', '/api/leaves', { from_date: '2030-02-10', to_date: '2030-02-01', reason: 'x' }); assert(r.status === 400, r.status); return r.data.error; });
  await check('TC48', 'Leave', 'Teacher approves the student leave', async () => { const r = await teacher('PUT', `/api/leaves/${leaveId}/review`, { status: 'Approved' }); const m = (await student('GET', '/api/leaves/mine')).data.data.find((l) => l.id === leaveId); assert(r.status === 200 && m.status === 'Approved', m.status); return 'status Approved'; });

  // ---------------- Reports / profile ----------------
  await check('TC49', 'Reports', 'Admin downloads attendance report as CSV', async () => { const r = await admin('GET', '/api/reports/attendance.csv'); assert(r.status === 200 && r.data.includes('Enrollment No') && r.data.split('\n').length > 50, r.status); return `${r.data.split('\n').length - 2} rows`; });
  await check('TC50', 'Profile', 'User changes password and logs in with the new one', async () => {
    const c = client(); await c('POST', '/api/auth/login', { email: 'priya.nair@college.edu', password: 'Teacher@123' });
    const r = await c('POST', '/api/auth/change-password', { current_password: 'Teacher@123', new_password: 'NewPass@1' });
    const again = await client()('POST', '/api/auth/login', { email: 'priya.nair@college.edu', password: 'NewPass@1' });
    assert(r.status === 200 && again.status === 200, `${r.status}/${again.status}`); return 'new password works';
  });
  await check('TC51', 'Login', 'Logout clears the session cookie', async () => { const c = client(); await c('POST', '/api/auth/login', { email: 'admin@college.edu', password: 'Admin@123' }); await c('POST', '/api/auth/logout'); const r = await c('GET', '/api/auth/me'); assert(r.status === 401, r.status); return 'HTTP 401 after logout'; });

  server.kill();
  const pass = results.filter((r) => r.result === 'PASS').length;
  console.log('\n ID    | Module      | Result | Test case');
  console.log('-'.repeat(90));
  for (const r of results) console.log(` ${r.id}  | ${r.module.padEnd(11)} | ${r.result}   | ${r.description}${r.result === 'FAIL' ? '  <-- ' + r.detail : ''}`);
  console.log(`\n${pass}/${results.length} test cases passed.`);
  fs.writeFileSync(path.join(__dirname, 'test-results.json'), JSON.stringify({ run_at: new Date().toISOString(), passed: pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
