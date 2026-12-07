/**
 * controllers/noticeController.js
 * Notice board. Students see notices for 'all' + 'student', teachers see 'all' + 'teacher'.
 */
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');

exports.list = (req, res) => {
  const where = [], p = {};
  if (req.user.role !== 'admin') { where.push("n.audience IN ('all', @role)"); p.role = req.user.role; }
  if (req.query.category) { where.push('n.category = @category'); p.category = req.query.category; }
  if (req.query.q) { where.push('(n.title LIKE @q OR n.body LIKE @q)'); p.q = `%${req.query.q}%`; }
  const limit = Math.min(100, Number(req.query.limit) || 100);
  const rows = db.prepare(`SELECT n.*, u.name AS author FROM notices n LEFT JOIN users u ON u.id = n.created_by
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY n.is_pinned DESC, n.created_at DESC LIMIT ${limit}`).all(p);
  res.json({ data: rows });
};

exports.create = (req, res) => {
  const { title, body, category, audience, is_pinned } = req.body;
  if (!title || !body) throw httpError(400, 'Title and message are required.');
  if (req.user.role === 'teacher' && audience === 'teacher') throw httpError(403, 'Teachers can post notices for students only.');
  const id = db.prepare('INSERT INTO notices (title, body, category, audience, is_pinned, created_by) VALUES (?,?,?,?,?,?)')
    .run(title, body, category || 'General', audience || 'all', is_pinned ? 1 : 0, req.user.id).lastInsertRowid;
  db.logActivity(req.user.id, `Published notice: ${title}`);
  res.status(201).json({ message: 'Notice published', id });
};

exports.update = (req, res) => {
  const n = db.prepare('SELECT * FROM notices WHERE id = ?').get(req.params.id);
  if (!n) throw httpError(404, 'Notice not found');
  if (req.user.role !== 'admin' && n.created_by !== req.user.id) throw httpError(403, 'You can edit only your own notices.');
  const { title, body, category, audience, is_pinned } = req.body;
  db.prepare('UPDATE notices SET title=?, body=?, category=?, audience=?, is_pinned=? WHERE id=?').run(title, body, category || 'General', audience || 'all', is_pinned ? 1 : 0, n.id);
  res.json({ message: 'Notice updated' });
};

exports.remove = (req, res) => {
  const n = db.prepare('SELECT * FROM notices WHERE id = ?').get(req.params.id);
  if (!n) throw httpError(404, 'Notice not found');
  if (req.user.role !== 'admin' && n.created_by !== req.user.id) throw httpError(403, 'You can delete only your own notices.');
  db.prepare('DELETE FROM notices WHERE id = ?').run(n.id);
  res.json({ message: 'Notice deleted' });
};
