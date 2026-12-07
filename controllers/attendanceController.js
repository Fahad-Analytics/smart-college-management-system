/**
 * controllers/attendanceController.js
 * Teachers mark attendance subject-wise for a date; students see their percentage.
 * Attendance % = (Present + Leave) / Total classes x 100. Below 75% => alert.
 */
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');
const { ymd } = require('../utils/helpers');

const THRESHOLD = 75;

/** Makes sure a teacher can only work with subjects assigned to them. */
function checkSubjectAccess(user, subjectId) {
  const sub = db.prepare('SELECT s.*, c.code AS course_code FROM subjects s JOIN courses c ON c.id = s.course_id WHERE s.id = ?').get(subjectId);
  if (!sub) throw httpError(404, 'Subject not found');
  if (user.role === 'teacher' && sub.teacher_id !== user.teacher_id) throw httpError(403, 'This subject is not assigned to you.');
  return sub;
}

/** Per-subject summary for one student (used by student portal and admin view). */
function studentSummary(studentId) {
  const rows = db.prepare(`
    SELECT sub.id AS subject_id, sub.code, sub.name,
           COUNT(a.id) AS total,
           COALESCE(SUM(a.status = 'P'), 0) AS present,
           COALESCE(SUM(a.status = 'L'), 0) AS leave,
           COALESCE(SUM(a.status = 'A'), 0) AS absent
    FROM students st
    JOIN subjects sub ON sub.course_id = st.course_id AND sub.semester = st.semester
    LEFT JOIN attendance a ON a.subject_id = sub.id AND a.student_id = st.id
    WHERE st.id = ?
    GROUP BY sub.id ORDER BY sub.code`).all(studentId);
  let T = 0, P = 0;
  for (const r of rows) {
    r.percentage = r.total ? +(((r.present + r.leave) / r.total) * 100).toFixed(1) : 0;
    r.is_low = r.total > 0 && r.percentage < THRESHOLD;
    // how many more classes must be attended in a row to reach 75%
    r.classes_needed = r.is_low ? Math.ceil((THRESHOLD * r.total - 100 * (r.present + r.leave)) / (100 - THRESHOLD)) : 0;
    T += r.total; P += r.present + r.leave;
  }
  const overall = T ? +((P / T) * 100).toFixed(1) : 0;
  return { subjects: rows, overall, total: T, attended: P, threshold: THRESHOLD, is_low: T > 0 && overall < THRESHOLD };
}

/** GET /api/attendance/sheet?subject_id=&date= */
exports.sheet = (req, res) => {
  const { subject_id } = req.query;
  const date = req.query.date || ymd();
  const sub = checkSubjectAccess(req.user, subject_id);
  const students = db.prepare(`
    SELECT st.id AS student_id, st.enrollment_no, st.roll_no, u.name, a.status,
      (SELECT ROUND(100.0 * SUM(x.status IN ('P','L')) / COUNT(*), 1) FROM attendance x WHERE x.student_id = st.id AND x.subject_id = @sid) AS pct
    FROM students st JOIN users u ON u.id = st.user_id
    LEFT JOIN attendance a ON a.student_id = st.id AND a.subject_id = @sid AND a.date = @date
    WHERE st.course_id = @cid AND st.semester = @sem
    ORDER BY st.enrollment_no`).all({ sid: sub.id, date, cid: sub.course_id, sem: sub.semester });
  const alreadyMarked = students.some((s) => s.status);
  res.json({ subject: sub, date, already_marked: alreadyMarked, students });
};

/** POST /api/attendance  { subject_id, date, records: [{student_id, status}] } */
exports.mark = (req, res) => {
  const { subject_id, date, records } = req.body;
  if (!subject_id || !date || !Array.isArray(records) || !records.length) throw httpError(400, 'Subject, date and at least one record are required.');
  if (date > ymd()) throw httpError(400, 'Attendance cannot be marked for a future date.');
  const sub = checkSubjectAccess(req.user, subject_id);
  const upsert = db.prepare(`INSERT INTO attendance (subject_id, student_id, date, status, marked_by) VALUES (?,?,?,?,?)
    ON CONFLICT(subject_id, student_id, date) DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by`);
  const save = db.transaction(() => {
    for (const r of records) {
      if (!['P', 'A', 'L'].includes(r.status)) throw httpError(400, 'Status must be P, A or L.');
      upsert.run(sub.id, r.student_id, date, r.status, req.user.id);
    }
  });
  save();
  const present = records.filter((r) => r.status === 'P').length;
  db.logActivity(req.user.id, `Marked attendance for ${sub.code} on ${date} (${present}/${records.length} present)`);
  res.json({ message: `Attendance saved: ${present} present, ${records.length - present} absent/leave.` });
};

/** GET /api/attendance/my  (student portal) */
exports.my = (req, res) => {
  const summary = studentSummary(req.user.student_id);
  summary.recent = db.prepare(`SELECT a.date, a.status, s.code, s.name FROM attendance a JOIN subjects s ON s.id = a.subject_id
    WHERE a.student_id = ? ORDER BY a.date DESC, s.code LIMIT 25`).all(req.user.student_id);
  summary.weekly = db.prepare(`SELECT strftime('%Y-%W', date) AS week, MIN(date) AS from_date,
      ROUND(100.0 * SUM(status IN ('P','L')) / COUNT(*), 1) AS pct
    FROM attendance WHERE student_id = ? GROUP BY week ORDER BY week`).all(req.user.student_id);
  res.json(summary);
};

/** GET /api/attendance/student/:id */
exports.forStudent = (req, res) => res.json(studentSummary(req.params.id));

/** GET /api/attendance/summary?course_id=&semester=&subject_id=  -> one row per student */
exports.summary = (req, res) => {
  const { course_id, semester, subject_id } = req.query;
  const where = [], p = {};
  if (course_id) { where.push('st.course_id = @course_id'); p.course_id = course_id; }
  if (semester) { where.push('st.semester = @semester'); p.semester = semester; }
  let join = 'LEFT JOIN attendance a ON a.student_id = st.id';
  if (subject_id) { join += ' AND a.subject_id = @subject_id'; p.subject_id = subject_id; checkSubjectAccess(req.user, subject_id); }
  else if (req.user.role === 'teacher') { join += ' AND a.subject_id IN (SELECT id FROM subjects WHERE teacher_id = @tid)'; p.tid = req.user.teacher_id; }
  const rows = db.prepare(`
    SELECT st.id, st.enrollment_no, u.name, c.code AS course_code, st.semester,
      COUNT(a.id) AS total, COALESCE(SUM(a.status IN ('P','L')), 0) AS attended,
      ROUND(100.0 * SUM(a.status IN ('P','L')) / NULLIF(COUNT(a.id), 0), 1) AS percentage
    FROM students st JOIN users u ON u.id = st.user_id JOIN courses c ON c.id = st.course_id
    ${join}
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    GROUP BY st.id HAVING total > 0 ORDER BY percentage ASC`).all(p);
  rows.forEach((r) => (r.is_low = r.percentage < THRESHOLD));
  res.json({ data: rows, threshold: THRESHOLD });
};

/** GET /api/attendance/low  -> students below 75% overall */
exports.low = (req, res) => {
  const t = Number(req.query.threshold) || THRESHOLD;
  const rows = db.prepare(`
    SELECT st.id, st.enrollment_no, u.name, u.email, c.code AS course_code, st.semester, st.guardian_phone,
      COUNT(a.id) AS total, ROUND(100.0 * SUM(a.status IN ('P','L')) / COUNT(a.id), 1) AS percentage
    FROM students st JOIN users u ON u.id = st.user_id JOIN courses c ON c.id = st.course_id
    JOIN attendance a ON a.student_id = st.id
    GROUP BY st.id HAVING percentage < ? ORDER BY percentage`).all(t);
  res.json({ data: rows, threshold: t });
};

/** GET /api/attendance/daily?days=30  -> college-wide daily % (dashboard chart) */
exports.daily = (req, res) => {
  const days = Math.min(90, Number(req.query.days) || 30);
  const rows = db.prepare(`SELECT date, ROUND(100.0 * SUM(status IN ('P','L')) / COUNT(*), 1) AS pct, COUNT(*) AS records
    FROM attendance WHERE date >= date('now','localtime', ?) GROUP BY date ORDER BY date`).all(`-${days} days`);
  res.json({ data: rows });
};

exports.studentSummary = studentSummary;
exports.THRESHOLD = THRESHOLD;
