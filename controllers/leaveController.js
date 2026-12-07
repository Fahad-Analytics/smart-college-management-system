/**
 * controllers/leaveController.js
 * Students and teachers apply for leave.
 *   - student leave  -> reviewed by teacher or admin
 *   - teacher leave  -> reviewed by admin
 */
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');

const SELECT = `SELECT l.*, u.name, u.role, r.name AS reviewer_name,
  CAST(julianday(l.to_date) - julianday(l.from_date) + 1 AS INTEGER) AS days,
  s.enrollment_no, c.code AS course_code, s.semester, t.employee_id
  FROM leave_requests l JOIN users u ON u.id = l.user_id
  LEFT JOIN users r ON r.id = l.reviewed_by
  LEFT JOIN students s ON s.user_id = u.id LEFT JOIN courses c ON c.id = s.course_id
  LEFT JOIN teachers t ON t.user_id = u.id`;

exports.apply = (req, res) => {
  const { leave_type, from_date, to_date, reason } = req.body;
  if (!from_date || !to_date || !reason) throw httpError(400, 'From date, to date and reason are required.');
  if (to_date < from_date) throw httpError(400, '"To" date cannot be before "From" date.');
  const overlap = db.prepare(`SELECT 1 FROM leave_requests WHERE user_id = ? AND status != 'Rejected' AND NOT (to_date < ? OR from_date > ?)`).get(req.user.id, from_date, to_date);
  if (overlap) throw httpError(400, 'You already have a leave request for these dates.');
  const id = db.prepare('INSERT INTO leave_requests (user_id, leave_type, from_date, to_date, reason) VALUES (?,?,?,?,?)')
    .run(req.user.id, leave_type || 'Casual', from_date, to_date, reason).lastInsertRowid;
  res.status(201).json({ message: 'Leave request submitted', id });
};

exports.mine = (req, res) => {
  res.json({ data: db.prepare(`${SELECT} WHERE l.user_id = ? ORDER BY l.created_at DESC`).all(req.user.id) });
};

/** Requests this user is allowed to review. */
exports.toReview = (req, res) => {
  const roles = req.user.role === 'admin' ? "('student','teacher')" : "('student')";
  const status = req.query.status;
  const rows = db.prepare(`${SELECT} WHERE u.role IN ${roles} AND l.user_id != ? ${status ? 'AND l.status = ?' : ''}
    ORDER BY l.status = 'Pending' DESC, l.created_at DESC`).all(...[req.user.id, status].filter(Boolean));
  res.json({ data: rows });
};

exports.review = (req, res) => {
  const { status, review_note } = req.body;
  if (!['Approved', 'Rejected'].includes(status)) throw httpError(400, 'Status must be Approved or Rejected.');
  const l = db.prepare('SELECT l.*, u.role, u.name FROM leave_requests l JOIN users u ON u.id = l.user_id WHERE l.id = ?').get(req.params.id);
  if (!l) throw httpError(404, 'Leave request not found');
  if (req.user.role === 'teacher' && l.role !== 'student') throw httpError(403, 'Teachers can review only student leave requests.');
  db.prepare("UPDATE leave_requests SET status = ?, review_note = ?, reviewed_by = ? WHERE id = ?").run(status, review_note || null, req.user.id, l.id);
  db.logActivity(req.user.id, `${status} leave request of ${l.name}`);
  res.json({ message: `Leave ${status.toLowerCase()}` });
};

exports.cancel = (req, res) => {
  const l = db.prepare('SELECT * FROM leave_requests WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!l) throw httpError(404, 'Leave request not found');
  if (l.status !== 'Pending') throw httpError(400, 'Only pending requests can be withdrawn.');
  db.prepare('DELETE FROM leave_requests WHERE id = ?').run(l.id);
  res.json({ message: 'Leave request withdrawn' });
};
