/**
 * controllers/timetableController.js
 * Weekly class timetable per course + semester. Teachers get their own teaching schedule.
 */
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');

const SELECT = `SELECT tt.*, s.code AS subject_code, s.name AS subject_name, s.type, c.code AS course_code, u.name AS teacher_name
  FROM timetable tt JOIN subjects s ON s.id = tt.subject_id JOIN courses c ON c.id = tt.course_id
  LEFT JOIN teachers t ON t.id = s.teacher_id LEFT JOIN users u ON u.id = t.user_id`;

exports.get = (req, res) => {
  let { course_id, semester } = req.query;
  if (req.user.role === 'student') { course_id = req.user.course_id; semester = req.user.semester; }
  if (req.user.role === 'teacher' && !course_id) {
    const rows = db.prepare(`${SELECT} WHERE s.teacher_id = ? ORDER BY tt.day, tt.period`).all(req.user.teacher_id);
    return res.json({ data: rows, mode: 'teacher' });
  }
  if (!course_id || !semester) throw httpError(400, 'Select course and semester.');
  const rows = db.prepare(`${SELECT} WHERE tt.course_id = ? AND tt.semester = ? ORDER BY tt.day, tt.period`).all(course_id, semester);
  res.json({ data: rows, mode: 'class' });
};

/** POST /api/timetable  -> add or replace a period (admin) */
exports.save = (req, res) => {
  const { course_id, semester, day, period, start_time, end_time, subject_id, room } = req.body;
  if (!course_id || !semester || !day || !period || !subject_id || !start_time || !end_time) throw httpError(400, 'All fields except room are required.');
  if (start_time >= end_time) throw httpError(400, 'End time must be after start time.');
  // clash check: same teacher in another class at the same day/period
  const clash = db.prepare(`SELECT c.code, tt.semester FROM timetable tt JOIN subjects s ON s.id = tt.subject_id JOIN courses c ON c.id = tt.course_id
    WHERE tt.day = ? AND tt.period = ? AND s.teacher_id = (SELECT teacher_id FROM subjects WHERE id = ?) AND s.teacher_id IS NOT NULL
    AND NOT (tt.course_id = ? AND tt.semester = ?)`).get(day, period, subject_id, course_id, semester);
  if (clash) throw httpError(400, `Teacher clash: the teacher already has ${clash.code} Sem ${clash.semester} in this period.`);
  db.prepare(`INSERT INTO timetable (course_id, semester, day, period, start_time, end_time, subject_id, room) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(course_id, semester, day, period) DO UPDATE SET start_time=excluded.start_time, end_time=excluded.end_time, subject_id=excluded.subject_id, room=excluded.room`)
    .run(course_id, semester, day, period, start_time, end_time, subject_id, room || null);
  db.logActivity(req.user.id, 'Updated the class timetable');
  res.json({ message: 'Timetable saved' });
};

exports.remove = (req, res) => {
  db.prepare('DELETE FROM timetable WHERE id = ?').run(req.params.id);
  res.json({ message: 'Period removed' });
};
