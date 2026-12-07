/**
 * controllers/publicController.js
 * Numbers shown on the landing page (no login needed, no personal data).
 */
const db = require('../db');
exports.stats = (req, res) => {
  const c = (sql) => db.prepare(sql).get().c;
  res.json({
    students: c('SELECT COUNT(*) c FROM students'),
    teachers: c('SELECT COUNT(*) c FROM teachers'),
    courses: c('SELECT COUNT(*) c FROM courses'),
    books: c('SELECT COALESCE(SUM(total_copies),0) c FROM books'),
  });
};
