/**
 * controllers/examController.js
 * Exams, marks entry (internal 30 + external 70), automatic grade & SGPA,
 * publishing results and the printable marksheet data.
 */
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');
const { computeResult, SCALE } = require('../utils/grading');

const EXAM_SELECT = `SELECT e.*, c.code AS course_code, c.name AS course_name,
  (SELECT COUNT(DISTINCT m.student_id) FROM marks m WHERE m.exam_id = e.id) AS students_with_marks
  FROM exams e JOIN courses c ON c.id = e.course_id`;

exports.list = (req, res) => {
  const where = [], p = {};
  if (req.query.course_id) { where.push('e.course_id = @course_id'); p.course_id = req.query.course_id; }
  if (req.user.role === 'student') { where.push('e.course_id = @cid AND e.is_published = 1'); p.cid = req.user.course_id; }
  if (req.user.role === 'teacher') { where.push('EXISTS (SELECT 1 FROM subjects s WHERE s.course_id = e.course_id AND s.semester = e.semester AND s.teacher_id = @tid)'); p.tid = req.user.teacher_id; }
  const rows = db.prepare(`${EXAM_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.start_date DESC, e.id DESC`).all(p);
  res.json({ data: rows });
};

exports.create = (req, res) => {
  const { name, course_id, semester, session, start_date } = req.body;
  if (!name || !course_id || !semester || !session) throw httpError(400, 'Name, course, semester and session are required.');
  const id = db.prepare('INSERT INTO exams (name, course_id, semester, session, start_date) VALUES (?,?,?,?,?)').run(name, course_id, semester, session, start_date || null).lastInsertRowid;
  db.logActivity(req.user.id, `Created exam: ${name} (${session})`);
  res.status(201).json({ message: 'Exam created', id });
};

exports.update = (req, res) => {
  const { name, course_id, semester, session, start_date } = req.body;
  db.prepare('UPDATE exams SET name=?, course_id=?, semester=?, session=?, start_date=? WHERE id=?').run(name, course_id, semester, session, start_date || null, req.params.id);
  res.json({ message: 'Exam updated' });
};

exports.remove = (req, res) => {
  db.prepare('DELETE FROM exams WHERE id = ?').run(req.params.id);
  res.json({ message: 'Exam deleted' });
};

function getExam(id) {
  const e = db.prepare(`${EXAM_SELECT} WHERE e.id = ?`).get(id);
  if (!e) throw httpError(404, 'Exam not found');
  return e;
}

/** Students who belong to this exam: current semester students OR anyone who already has marks. */
function examStudents(exam) {
  // a published (old) exam belongs only to students who have marks in it
  const cond = exam.is_published ? 'st.id IN (SELECT student_id FROM marks WHERE exam_id = @eid)'
    : '(st.semester = @sem OR st.id IN (SELECT student_id FROM marks WHERE exam_id = @eid))';
  return db.prepare(`SELECT st.id, st.enrollment_no, st.roll_no, u.name FROM students st JOIN users u ON u.id = st.user_id
    WHERE st.course_id = @cid AND ${cond} ORDER BY st.enrollment_no`).all({ cid: exam.course_id, sem: exam.semester, eid: exam.id });
}

/** GET /api/exams/:id/subjects */
exports.subjects = (req, res) => {
  const exam = getExam(req.params.id);
  const p = { cid: exam.course_id, sem: exam.semester };
  let extra = '';
  if (req.user.role === 'teacher') { extra = 'AND s.teacher_id = @tid'; p.tid = req.user.teacher_id; }
  const subs = db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM marks m WHERE m.subject_id = s.id AND m.exam_id = ${exam.id}) AS entered
    FROM subjects s WHERE s.course_id = @cid AND s.semester = @sem ${extra} ORDER BY s.code`).all(p);
  res.json({ exam, data: subs });
};

/** GET /api/exams/:id/sheet?subject_id= */
exports.sheet = (req, res) => {
  const exam = getExam(req.params.id);
  const sub = db.prepare('SELECT * FROM subjects WHERE id = ?').get(req.query.subject_id);
  if (!sub || sub.course_id !== exam.course_id || sub.semester !== exam.semester) throw httpError(400, 'Subject does not belong to this exam.');
  if (req.user.role === 'teacher' && sub.teacher_id !== req.user.teacher_id) throw httpError(403, 'This subject is not assigned to you.');
  const marks = db.prepare('SELECT * FROM marks WHERE exam_id = ? AND subject_id = ?').all(exam.id, sub.id);
  const byStudent = Object.fromEntries(marks.map((m) => [m.student_id, m]));
  const students = examStudents(exam).map((s) => ({ ...s, internal_marks: byStudent[s.id]?.internal_marks ?? null, external_marks: byStudent[s.id]?.external_marks ?? null }));
  res.json({ exam, subject: sub, students });
};

/** POST /api/exams/:id/marks { subject_id, records: [{student_id, internal_marks, external_marks}] } */
exports.saveMarks = (req, res) => {
  const exam = getExam(req.params.id);
  if (exam.is_published && req.user.role !== 'admin') throw httpError(400, 'Result is already published. Ask the admin to unpublish it to make changes.');
  const { subject_id, records } = req.body;
  const sub = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subject_id);
  if (!sub || sub.course_id !== exam.course_id) throw httpError(400, 'Invalid subject.');
  if (req.user.role === 'teacher' && sub.teacher_id !== req.user.teacher_id) throw httpError(403, 'This subject is not assigned to you.');
  if (!Array.isArray(records)) throw httpError(400, 'Records are required.');
  const upsert = db.prepare(`INSERT INTO marks (exam_id, student_id, subject_id, internal_marks, external_marks, entered_by) VALUES (?,?,?,?,?,?)
    ON CONFLICT(exam_id, student_id, subject_id) DO UPDATE SET internal_marks = excluded.internal_marks, external_marks = excluded.external_marks, entered_by = excluded.entered_by`);
  let saved = 0;
  db.transaction(() => {
    for (const r of records) {
      if (r.internal_marks === null || r.internal_marks === '' || r.external_marks === null || r.external_marks === '') continue;
      const i = Number(r.internal_marks), e = Number(r.external_marks);
      if (!(i >= 0 && i <= 30) || !(e >= 0 && e <= 70)) throw httpError(400, 'Internal marks must be 0-30 and external marks 0-70.');
      upsert.run(exam.id, r.student_id, sub.id, i, e, req.user.id);
      saved++;
    }
  })();
  db.logActivity(req.user.id, `Entered marks of ${saved} students for ${sub.code} (${exam.name})`);
  res.json({ message: `Marks saved for ${saved} student(s).` });
};

/** POST /api/exams/:id/publish { publish: true|false } */
exports.publish = (req, res) => {
  const exam = getExam(req.params.id);
  const publish = req.body.publish ? 1 : 0;
  db.prepare('UPDATE exams SET is_published = ? WHERE id = ?').run(publish, exam.id);
  db.logActivity(req.user.id, `${publish ? 'Published' : 'Unpublished'} result: ${exam.name} ${exam.course_code} Sem ${exam.semester}`);
  res.json({ message: publish ? 'Result published. Students can now see it.' : 'Result hidden from students.' });
};

/** Builds the result of one student in one exam. */
function studentResult(examId, studentId) {
  const exam = getExam(examId);
  const student = db.prepare(`SELECT st.*, u.name, c.code AS course_code, c.name AS course_name FROM students st
    JOIN users u ON u.id = st.user_id JOIN courses c ON c.id = st.course_id WHERE st.id = ?`).get(studentId);
  if (!student) throw httpError(404, 'Student not found');
  const rows = db.prepare(`SELECT s.code, s.name, s.credits, s.type, m.internal_marks, m.external_marks
    FROM marks m JOIN subjects s ON s.id = m.subject_id WHERE m.exam_id = ? AND m.student_id = ? ORDER BY s.code`).all(examId, studentId);
  return { exam, student, ...computeResult(rows) };
}

/** GET /api/exams/:id/results  -> class result list + statistics */
exports.results = (req, res) => {
  const exam = getExam(req.params.id);
  const totalSubjects = db.prepare('SELECT COUNT(*) c FROM subjects WHERE course_id = ? AND semester = ?').get(exam.course_id, exam.semester).c;
  const list = examStudents(exam).map((s) => {
    const r = studentResult(exam.id, s.id);
    return { id: s.id, name: s.name, enrollment_no: s.enrollment_no, subjects_entered: r.subjects.length, total: r.total, max_marks: r.max_marks,
      percentage: r.percentage, sgpa: r.sgpa, status: r.subjects.length < totalSubjects ? 'Incomplete' : r.status };
  });
  const complete = list.filter((r) => r.status !== 'Incomplete');
  const passed = complete.filter((r) => r.status === 'Pass');
  const dist = {};
  SCALE.forEach((g) => (dist[g.grade] = 0));
  db.prepare('SELECT internal_marks + external_marks AS t FROM marks WHERE exam_id = ?').all(exam.id).forEach(({ t }) => { dist[SCALE.find((s) => t >= s.min).grade]++; });
  const sorted = [...complete].sort((a, b) => b.sgpa - a.sgpa);
  res.json({
    exam, total_subjects: totalSubjects, data: list,
    stats: {
      appeared: complete.length, passed: passed.length,
      pass_percentage: complete.length ? +((passed.length / complete.length) * 100).toFixed(1) : 0,
      average_sgpa: complete.length ? +(complete.reduce((a, r) => a + r.sgpa, 0) / complete.length).toFixed(2) : 0,
      topper: sorted[0] || null, grade_distribution: dist,
    },
  });
};

/** GET /api/exams/:id/result/:studentId */
exports.result = (req, res) => {
  if (req.user.role === 'student' && Number(req.params.studentId) !== req.user.student_id) throw httpError(403, 'You can only view your own result.');
  const r = studentResult(req.params.id, req.params.studentId);
  if (req.user.role === 'student' && !r.exam.is_published) throw httpError(403, 'Result not published yet.');
  res.json(r);
};

/** GET /api/exams/my-results  (student portal) */
exports.myResults = (req, res) => {
  const exams = db.prepare(`SELECT DISTINCT e.id FROM exams e JOIN marks m ON m.exam_id = e.id
    WHERE m.student_id = ? AND e.is_published = 1 ORDER BY e.start_date DESC`).all(req.user.student_id);
  res.json({ data: exams.map((e) => studentResult(e.id, req.user.student_id)), scale: SCALE });
};

exports.studentResult = studentResult;
