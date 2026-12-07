/**
 * controllers/dashboardController.js
 * One endpoint per role that returns all numbers and chart data for that dashboard.
 */
const db = require('../db');
const { studentSummary } = require('./attendanceController');
const { feeAccount } = require('./feeController');
const { studentResult } = require('./examController');

const one = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);
const todayDow = () => { const d = new Date().getDay(); return d === 0 ? 7 : d; }; // 1 = Monday

exports.admin = (req, res) => {
  const counts = {
    students: one('SELECT COUNT(*) c FROM students').c,
    teachers: one('SELECT COUNT(*) c FROM teachers').c,
    courses: one('SELECT COUNT(*) c FROM courses').c,
    subjects: one('SELECT COUNT(*) c FROM subjects').c,
    books: one('SELECT COALESCE(SUM(total_copies),0) c FROM books').c,
    books_issued: one('SELECT COUNT(*) c FROM book_issues WHERE return_date IS NULL').c,
    books_overdue: one("SELECT COUNT(*) c FROM book_issues WHERE return_date IS NULL AND due_date < date('now','localtime')").c,
    pending_leaves: one("SELECT COUNT(*) c FROM leave_requests WHERE status = 'Pending'").c,
  };
  const fee = {
    collected: one("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE status='Success'").v,
    this_month: one("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE status='Success' AND strftime('%Y-%m', paid_at) = strftime('%Y-%m','now','localtime')").v,
  };
  const dueRows = all(`SELECT (f.tuition_fee+f.exam_fee+f.library_fee+f.other_fee) total,
      COALESCE((SELECT SUM(amount) FROM payments p WHERE p.student_id = s.id AND p.fee_structure_id = f.id AND p.status='Success'),0) paid
    FROM students s JOIN fee_structures f ON f.course_id = s.course_id AND f.semester = s.semester`);
  fee.pending = dueRows.reduce((a, r) => a + Math.max(0, r.total - r.paid), 0);
  fee.status = {
    paid: dueRows.filter((r) => r.paid >= r.total).length,
    partial: dueRows.filter((r) => r.paid > 0 && r.paid < r.total).length,
    unpaid: dueRows.filter((r) => r.paid === 0).length,
  };
  const att = one(`SELECT ROUND(100.0 * SUM(status IN ('P','L')) / COUNT(*), 1) pct FROM attendance WHERE date >= date('now','localtime','-30 days')`);
  const lastDay = one('SELECT MAX(date) d FROM attendance').d;
  const lastDayPct = lastDay ? one(`SELECT ROUND(100.0 * SUM(status IN ('P','L')) / COUNT(*), 1) pct FROM attendance WHERE date = ?`, lastDay).pct : 0;
  const low = one(`SELECT COUNT(*) c FROM (SELECT student_id, 100.0 * SUM(status IN ('P','L')) / COUNT(*) p FROM attendance GROUP BY student_id HAVING p < 75)`).c;

  res.json({
    counts, fee,
    attendance: { avg_30_days: att.pct || 0, last_day: lastDay, last_day_pct: lastDayPct, low_count: low },
    charts: {
      by_course: all('SELECT c.code AS label, COUNT(s.id) AS value FROM courses c LEFT JOIN students s ON s.course_id = c.id GROUP BY c.id ORDER BY c.id'),
      fee_by_month: all(`SELECT strftime('%Y-%m', paid_at) AS month, SUM(amount) AS amount FROM payments WHERE status='Success'
        AND paid_at >= date('now','localtime','-11 months','start of month') GROUP BY month ORDER BY month`),
      attendance_trend: all(`SELECT date, ROUND(100.0 * SUM(status IN ('P','L')) / COUNT(*), 1) AS pct FROM attendance
        WHERE date >= date('now','localtime','-30 days') GROUP BY date ORDER BY date`),
      gender: all('SELECT gender AS label, COUNT(*) AS value FROM students GROUP BY gender'),
      course_attendance: all(`SELECT c.code AS label, ROUND(100.0 * SUM(a.status IN ('P','L')) / COUNT(*), 1) AS value
        FROM attendance a JOIN students s ON s.id = a.student_id JOIN courses c ON c.id = s.course_id GROUP BY c.id ORDER BY c.id`),
    },
    recent_payments: all(`SELECT p.receipt_no, p.amount, p.method, p.paid_at, u.name, c.code AS course_code FROM payments p
      JOIN students s ON s.id = p.student_id JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id ORDER BY p.paid_at DESC LIMIT 6`),
    notices: all('SELECT id, title, category, created_at, is_pinned FROM notices ORDER BY is_pinned DESC, created_at DESC LIMIT 4'),
    activity: all('SELECT a.action, a.created_at, u.name FROM activity_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 7'),
  });
};

exports.teacher = (req, res) => {
  const tid = req.user.teacher_id;
  const subjects = all(`SELECT s.id, s.code, s.name, s.semester, s.type, c.code AS course_code,
      (SELECT COUNT(*) FROM students st WHERE st.course_id = s.course_id AND st.semester = s.semester) AS students,
      (SELECT ROUND(100.0 * SUM(a.status IN ('P','L')) / COUNT(*), 1) FROM attendance a WHERE a.subject_id = s.id) AS attendance_pct,
      (SELECT COUNT(DISTINCT date) FROM attendance a WHERE a.subject_id = s.id) AS classes_held
    FROM subjects s JOIN courses c ON c.id = s.course_id WHERE s.teacher_id = ?
      AND EXISTS (SELECT 1 FROM students st WHERE st.course_id = s.course_id AND st.semester = s.semester) -- only classes running this semester
    ORDER BY c.id, s.semester`, tid);
  const today = all(`SELECT tt.period, tt.start_time, tt.end_time, tt.room, s.id AS subject_id, s.code, s.name, c.code AS course_code, tt.semester
    FROM timetable tt JOIN subjects s ON s.id = tt.subject_id JOIN courses c ON c.id = tt.course_id
    WHERE s.teacher_id = ? AND tt.day = ? ORDER BY tt.period`, tid, todayDow());
  const low = all(`SELECT st.id, u.name, st.enrollment_no, sub.code, ROUND(100.0 * SUM(a.status IN ('P','L')) / COUNT(*), 1) AS pct
    FROM attendance a JOIN subjects sub ON sub.id = a.subject_id JOIN students st ON st.id = a.student_id JOIN users u ON u.id = st.user_id
    WHERE sub.teacher_id = ? GROUP BY st.id, sub.id HAVING pct < 75 ORDER BY pct LIMIT 8`, tid);
  res.json({
    profile: req.user,
    counts: {
      subjects: subjects.length,
      students: one(`SELECT COUNT(DISTINCT st.id) c FROM students st JOIN subjects s ON s.course_id = st.course_id AND s.semester = st.semester WHERE s.teacher_id = ?`, tid).c,
      classes_today: today.length,
      pending_leaves: one("SELECT COUNT(*) c FROM leave_requests l JOIN users u ON u.id = l.user_id WHERE u.role='student' AND l.status='Pending'").c,
      classes_week: one('SELECT COUNT(*) c FROM timetable tt JOIN subjects s ON s.id = tt.subject_id WHERE s.teacher_id = ?', tid).c,
    },
    subjects, today, low_attendance: low,
    notices: all("SELECT id, title, category, created_at FROM notices WHERE audience IN ('all','teacher') ORDER BY is_pinned DESC, created_at DESC LIMIT 4"),
  });
};

exports.student = (req, res) => {
  const sid = req.user.student_id;
  const profile = one(`SELECT s.*, u.name, u.email, u.phone, c.code AS course_code, c.name AS course_name FROM students s
    JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id WHERE s.id = ?`, sid);
  const attendance = studentSummary(sid);
  const fees = feeAccount(sid);
  const lastExam = one(`SELECT e.id FROM exams e JOIN marks m ON m.exam_id = e.id WHERE m.student_id = ? AND e.is_published = 1 ORDER BY e.start_date DESC LIMIT 1`, sid);
  const result = lastExam ? studentResult(lastExam.id, sid) : null;
  const today = all(`SELECT tt.period, tt.start_time, tt.end_time, tt.room, s.code, s.name, u.name AS teacher
    FROM timetable tt JOIN subjects s ON s.id = tt.subject_id LEFT JOIN teachers t ON t.id = s.teacher_id LEFT JOIN users u ON u.id = t.user_id
    WHERE tt.course_id = ? AND tt.semester = ? AND tt.day = ? ORDER BY tt.period`, profile.course_id, profile.semester, todayDow());
  res.json({
    profile, attendance,
    fees: { total_due: fees.total_due, current: fees.fees[fees.fees.length - 1] || null },
    result: result && { exam: `${result.exam.name} (${result.exam.session})`, sgpa: result.sgpa, percentage: result.percentage, status: result.status, subjects: result.subjects.map((s) => ({ code: s.code, total: s.total, grade: s.grade })) },
    today,
    books: all(`SELECT b.title, i.due_date, i.issue_date FROM book_issues i JOIN books b ON b.id = i.book_id WHERE i.student_id = ? AND i.return_date IS NULL`, sid),
    leaves: all('SELECT leave_type, from_date, to_date, status FROM leave_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 3', req.user.id),
    notices: all("SELECT id, title, category, created_at, is_pinned FROM notices WHERE audience IN ('all','student') ORDER BY is_pinned DESC, created_at DESC LIMIT 4"),
  });
};
