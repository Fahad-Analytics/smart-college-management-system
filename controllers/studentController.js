/**
 * controllers/studentController.js
 * Student CRUD with search, filters and pagination.
 * Creating a student also creates a login account (users table) in one transaction.
 */
const bcrypt = require('bcryptjs');
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');
const { isEmail, isPhone } = require('../middleware/validate');

const BASE_SELECT = `
  SELECT s.*, u.name, u.email, u.phone, u.is_active, c.code AS course_code, c.name AS course_name
  FROM students s
  JOIN users u   ON u.id = s.user_id
  JOIN courses c ON c.id = s.course_id`;

/** GET /api/students?q=&course_id=&semester=&page=&limit= */
exports.list = (req, res) => {
  const { q, course_id, semester, gender } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(500, Number(req.query.limit) || 10);
  const where = [];
  const params = {};
  if (q) { where.push('(u.name LIKE @q OR s.enrollment_no LIKE @q OR u.email LIKE @q OR s.city LIKE @q)'); params.q = `%${q}%`; }
  if (course_id) { where.push('s.course_id = @course_id'); params.course_id = course_id; }
  if (semester) { where.push('s.semester = @semester'); params.semester = semester; }
  if (gender) { where.push('s.gender = @gender'); params.gender = gender; }
  const whereSql = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) AS c FROM students s JOIN users u ON u.id = s.user_id ${whereSql}`).get(params).c;
  const rows = db.prepare(`${BASE_SELECT} ${whereSql} ORDER BY c.code, s.semester, s.enrollment_no LIMIT ${limit} OFFSET ${(page - 1) * limit}`).all(params);
  res.json({ data: rows, total, page, pages: Math.ceil(total / limit) });
};

/** GET /api/students/:id  (full profile with attendance %, fee balance) */
exports.get = (req, res) => {
  const s = db.prepare(`${BASE_SELECT} WHERE s.id = ?`).get(req.params.id);
  if (!s) throw httpError(404, 'Student not found');
  const att = db.prepare(`SELECT COUNT(*) total, SUM(status IN ('P','L')) present FROM attendance WHERE student_id = ?`).get(s.id);
  s.attendance_pct = att.total ? +((att.present / att.total) * 100).toFixed(1) : null;
  const fee = db.prepare(`SELECT (tuition_fee+exam_fee+library_fee+other_fee) total FROM fee_structures WHERE course_id=? AND semester=?`).get(s.course_id, s.semester);
  const paid = db.prepare(`SELECT COALESCE(SUM(p.amount),0) paid FROM payments p JOIN fee_structures f ON f.id=p.fee_structure_id
                           WHERE p.student_id=? AND f.semester=? AND p.status='Success'`).get(s.id, s.semester).paid;
  s.fee_total = fee?.total || 0;
  s.fee_paid = paid;
  s.fee_due = Math.max(0, s.fee_total - paid);
  res.json({ data: s });
};

function validate(b, isNew) {
  if (!b.name || !b.email || !b.enrollment_no || !b.course_id || !b.semester) throw httpError(400, 'Name, email, enrollment no, course and semester are required.');
  if (!isEmail(b.email)) throw httpError(400, 'Please enter a valid email address.');
  if (!isPhone(b.phone)) throw httpError(400, 'Phone must be a valid 10 digit Indian mobile number.');
  if (isNew && b.password && b.password.length < 6) throw httpError(400, 'Password must be at least 6 characters.');
}

/** POST /api/students */
exports.create = (req, res) => {
  const b = req.body;
  validate(b, true);
  const create = db.transaction(() => {
    const userId = db.prepare('INSERT INTO users (name, email, password_hash, role, phone) VALUES (?,?,?,?,?)')
      .run(b.name.trim(), b.email.trim().toLowerCase(), bcrypt.hashSync(b.password || 'Student@123', 10), 'student', b.phone || null).lastInsertRowid;
    return db.prepare(`INSERT INTO students (user_id, enrollment_no, roll_no, course_id, semester, section, gender, dob, guardian_name, guardian_phone, address, city, admission_year)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(userId, b.enrollment_no.trim().toUpperCase(), b.roll_no || null, b.course_id, b.semester, b.section || 'A',
      b.gender || null, b.dob || null, b.guardian_name || null, b.guardian_phone || null, b.address || null, b.city || null, b.admission_year || new Date().getFullYear()).lastInsertRowid;
  });
  const id = create();
  db.logActivity(req.user.id, `Added student ${b.name} (${b.enrollment_no})`);
  res.status(201).json({ message: 'Student added successfully', id });
};

/** PUT /api/students/:id */
exports.update = (req, res) => {
  const b = req.body;
  validate(b, false);
  const s = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!s) throw httpError(404, 'Student not found');
  db.transaction(() => {
    db.prepare('UPDATE users SET name=?, email=?, phone=? WHERE id=?').run(b.name.trim(), b.email.trim().toLowerCase(), b.phone || null, s.user_id);
    db.prepare(`UPDATE students SET enrollment_no=?, roll_no=?, course_id=?, semester=?, section=?, gender=?, dob=?, guardian_name=?, guardian_phone=?, address=?, city=?, admission_year=? WHERE id=?`)
      .run(b.enrollment_no.trim().toUpperCase(), b.roll_no || null, b.course_id, b.semester, b.section || 'A', b.gender || null, b.dob || null, b.guardian_name || null,
        b.guardian_phone || null, b.address || null, b.city || null, b.admission_year || s.admission_year, s.id);
    if (b.password) db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(b.password, 10), s.user_id);
  })();
  db.logActivity(req.user.id, `Updated student ${b.name}`);
  res.json({ message: 'Student updated successfully' });
};

/** DELETE /api/students/:id (deleting the user cascades to the student row and its records) */
exports.remove = (req, res) => {
  const s = db.prepare('SELECT s.user_id, u.name FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = ?').get(req.params.id);
  if (!s) throw httpError(404, 'Student not found');
  db.prepare('DELETE FROM users WHERE id = ?').run(s.user_id);
  db.logActivity(req.user.id, `Deleted student ${s.name}`);
  res.json({ message: 'Student deleted' });
};
