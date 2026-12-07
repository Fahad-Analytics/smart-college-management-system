/**
 * controllers/courseController.js
 * Courses (programmes) and their subjects.
 */
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');

// ---------- Courses ----------
exports.listCourses = (req, res) => {
  const rows = db.prepare(`SELECT c.*,
      (SELECT COUNT(*) FROM students s WHERE s.course_id = c.id) AS student_count,
      (SELECT COUNT(*) FROM subjects s WHERE s.course_id = c.id) AS subject_count
    FROM courses c ORDER BY c.id`).all();
  res.json({ data: rows });
};

exports.createCourse = (req, res) => {
  const { code, name, department, duration_years, total_semesters, intake } = req.body;
  if (!code || !name || !department) throw httpError(400, 'Code, name and department are required.');
  const id = db.prepare('INSERT INTO courses (code, name, department, duration_years, total_semesters, intake) VALUES (?,?,?,?,?,?)')
    .run(code.trim().toUpperCase(), name, department, duration_years || 3, total_semesters || 6, intake || 60).lastInsertRowid;
  db.logActivity(req.user.id, `Created course ${code}`);
  res.status(201).json({ message: 'Course created', id });
};

exports.updateCourse = (req, res) => {
  const { code, name, department, duration_years, total_semesters, intake } = req.body;
  const r = db.prepare('UPDATE courses SET code=?, name=?, department=?, duration_years=?, total_semesters=?, intake=? WHERE id=?')
    .run(code.trim().toUpperCase(), name, department, duration_years, total_semesters, intake, req.params.id);
  if (!r.changes) throw httpError(404, 'Course not found');
  res.json({ message: 'Course updated' });
};

exports.removeCourse = (req, res) => {
  const n = db.prepare('SELECT COUNT(*) c FROM students WHERE course_id = ?').get(req.params.id).c;
  if (n) throw httpError(400, `Cannot delete: ${n} student(s) are enrolled in this course.`);
  db.prepare('DELETE FROM courses WHERE id = ?').run(req.params.id);
  res.json({ message: 'Course deleted' });
};

// ---------- Subjects ----------
exports.listSubjects = (req, res) => {
  const { course_id, semester, q } = req.query;
  const where = [], p = {};
  if (course_id) { where.push('s.course_id = @course_id'); p.course_id = course_id; }
  if (semester) { where.push('s.semester = @semester'); p.semester = semester; }
  if (q) { where.push('(s.name LIKE @q OR s.code LIKE @q)'); p.q = `%${q}%`; }
  // a teacher only sees the subjects assigned to them when ?mine=1
  if (req.query.mine && req.user.role === 'teacher') { where.push('s.teacher_id = @tid'); p.tid = req.user.teacher_id; }
  const rows = db.prepare(`SELECT s.*, c.code AS course_code, u.name AS teacher_name,
      (SELECT COUNT(*) FROM students st WHERE st.course_id = s.course_id AND st.semester = s.semester) AS student_count
      FROM subjects s JOIN courses c ON c.id = s.course_id
      LEFT JOIN teachers t ON t.id = s.teacher_id LEFT JOIN users u ON u.id = t.user_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.id, s.semester, s.code`).all(p);
  res.json({ data: rows });
};

exports.createSubject = (req, res) => {
  const { code, name, course_id, semester, credits, type, teacher_id } = req.body;
  if (!code || !name || !course_id || !semester) throw httpError(400, 'Code, name, course and semester are required.');
  const id = db.prepare('INSERT INTO subjects (code, name, course_id, semester, credits, type, teacher_id) VALUES (?,?,?,?,?,?,?)')
    .run(code.trim().toUpperCase(), name, course_id, semester, credits || 4, type || 'Theory', teacher_id || null).lastInsertRowid;
  db.logActivity(req.user.id, `Created subject ${code} - ${name}`);
  res.status(201).json({ message: 'Subject created', id });
};

exports.updateSubject = (req, res) => {
  const { code, name, course_id, semester, credits, type, teacher_id } = req.body;
  const r = db.prepare('UPDATE subjects SET code=?, name=?, course_id=?, semester=?, credits=?, type=?, teacher_id=? WHERE id=?')
    .run(code.trim().toUpperCase(), name, course_id, semester, credits, type || 'Theory', teacher_id || null, req.params.id);
  if (!r.changes) throw httpError(404, 'Subject not found');
  res.json({ message: 'Subject updated' });
};

exports.removeSubject = (req, res) => {
  db.prepare('DELETE FROM subjects WHERE id = ?').run(req.params.id);
  res.json({ message: 'Subject deleted' });
};
