/**
 * controllers/teacherController.js
 * Teacher CRUD. Like students, a teacher has a row in users (login) and in teachers (profile).
 */
const bcrypt = require('bcryptjs');
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');
const { isEmail, isPhone } = require('../middleware/validate');

const BASE = `SELECT t.*, u.name, u.email, u.phone, u.is_active,
  (SELECT COUNT(*) FROM subjects s WHERE s.teacher_id = t.id) AS subject_count,
  (SELECT GROUP_CONCAT(s.code, ', ') FROM subjects s WHERE s.teacher_id = t.id) AS subject_codes
  FROM teachers t JOIN users u ON u.id = t.user_id`;

exports.list = (req, res) => {
  const { q, department } = req.query;
  const where = [], p = {};
  if (q) { where.push('(u.name LIKE @q OR t.employee_id LIKE @q OR u.email LIKE @q)'); p.q = `%${q}%`; }
  if (department) { where.push('t.department = @department'); p.department = department; }
  const rows = db.prepare(`${BASE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY t.employee_id`).all(p);
  res.json({ data: rows, total: rows.length });
};

exports.get = (req, res) => {
  const t = db.prepare(`${BASE} WHERE t.id = ?`).get(req.params.id);
  if (!t) throw httpError(404, 'Teacher not found');
  t.subjects = db.prepare('SELECT s.*, c.code AS course_code FROM subjects s JOIN courses c ON c.id = s.course_id WHERE teacher_id = ?').all(t.id);
  res.json({ data: t });
};

function validate(b) {
  if (!b.name || !b.email || !b.employee_id || !b.department || !b.designation) throw httpError(400, 'Name, email, employee id, department and designation are required.');
  if (!isEmail(b.email)) throw httpError(400, 'Please enter a valid email address.');
  if (!isPhone(b.phone)) throw httpError(400, 'Phone must be a valid 10 digit Indian mobile number.');
}

exports.create = (req, res) => {
  const b = req.body;
  validate(b);
  const id = db.transaction(() => {
    const uid = db.prepare('INSERT INTO users (name, email, password_hash, role, phone) VALUES (?,?,?,?,?)')
      .run(b.name.trim(), b.email.trim().toLowerCase(), bcrypt.hashSync(b.password || 'Teacher@123', 10), 'teacher', b.phone || null).lastInsertRowid;
    return db.prepare('INSERT INTO teachers (user_id, employee_id, department, designation, qualification, joining_date, salary) VALUES (?,?,?,?,?,?,?)')
      .run(uid, b.employee_id.trim().toUpperCase(), b.department, b.designation, b.qualification || null, b.joining_date || null, b.salary || null).lastInsertRowid;
  })();
  db.logActivity(req.user.id, `Added teacher ${b.name}`);
  res.status(201).json({ message: 'Teacher added successfully', id });
};

exports.update = (req, res) => {
  const b = req.body;
  validate(b);
  const t = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.params.id);
  if (!t) throw httpError(404, 'Teacher not found');
  db.transaction(() => {
    db.prepare('UPDATE users SET name=?, email=?, phone=? WHERE id=?').run(b.name.trim(), b.email.trim().toLowerCase(), b.phone || null, t.user_id);
    db.prepare('UPDATE teachers SET employee_id=?, department=?, designation=?, qualification=?, joining_date=?, salary=? WHERE id=?')
      .run(b.employee_id.trim().toUpperCase(), b.department, b.designation, b.qualification || null, b.joining_date || null, b.salary || null, t.id);
    if (b.password) db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(b.password, 10), t.user_id);
  })();
  db.logActivity(req.user.id, `Updated teacher ${b.name}`);
  res.json({ message: 'Teacher updated successfully' });
};

exports.remove = (req, res) => {
  const t = db.prepare('SELECT t.user_id, u.name FROM teachers t JOIN users u ON u.id=t.user_id WHERE t.id = ?').get(req.params.id);
  if (!t) throw httpError(404, 'Teacher not found');
  db.prepare('DELETE FROM users WHERE id = ?').run(t.user_id); // subjects.teacher_id becomes NULL automatically
  db.logActivity(req.user.id, `Removed teacher ${t.name}`);
  res.json({ message: 'Teacher removed' });
};
