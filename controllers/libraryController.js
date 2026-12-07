/**
 * controllers/libraryController.js
 * Book catalogue, issue and return. Late return fine = ₹5 per day after the 14-day due date.
 */
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');
const { ymd, addDays, daysBetween } = require('../utils/helpers');

const LOAN_DAYS = 14;
const FINE_PER_DAY = 5;
const MAX_BOOKS = 3;

exports.listBooks = (req, res) => {
  const { q, category } = req.query;
  const where = [], p = {};
  if (q) { where.push('(title LIKE @q OR author LIKE @q OR isbn LIKE @q)'); p.q = `%${q}%`; }
  if (category) { where.push('category = @category'); p.category = category; }
  const rows = db.prepare(`SELECT * FROM books ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY title`).all(p);
  const categories = db.prepare('SELECT DISTINCT category FROM books WHERE category IS NOT NULL ORDER BY category').all().map((r) => r.category);
  res.json({ data: rows, categories });
};

exports.saveBook = (req, res) => {
  const b = req.body;
  if (!b.title || !b.author) throw httpError(400, 'Title and author are required.');
  const total = Math.max(1, Number(b.total_copies) || 1);
  if (req.params.id) {
    const old = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
    if (!old) throw httpError(404, 'Book not found');
    const issued = old.total_copies - old.available_copies;
    if (total < issued) throw httpError(400, `${issued} copies are issued right now; total cannot be less than that.`);
    db.prepare('UPDATE books SET isbn=?, title=?, author=?, publisher=?, category=?, total_copies=?, available_copies=?, shelf=? WHERE id=?')
      .run(b.isbn || null, b.title, b.author, b.publisher || null, b.category || null, total, total - issued, b.shelf || null, old.id);
    return res.json({ message: 'Book updated' });
  }
  const id = db.prepare('INSERT INTO books (isbn, title, author, publisher, category, total_copies, available_copies, shelf) VALUES (?,?,?,?,?,?,?,?)')
    .run(b.isbn || null, b.title, b.author, b.publisher || null, b.category || null, total, total, b.shelf || null).lastInsertRowid;
  db.logActivity(req.user.id, `Added book: ${b.title}`);
  res.status(201).json({ message: 'Book added', id });
};

exports.removeBook = (req, res) => {
  const out = db.prepare('SELECT COUNT(*) c FROM book_issues WHERE book_id = ? AND return_date IS NULL').get(req.params.id).c;
  if (out) throw httpError(400, 'This book has copies issued. Collect them before deleting.');
  db.prepare('DELETE FROM books WHERE id = ?').run(req.params.id);
  res.json({ message: 'Book deleted' });
};

/** Adds live fine calculation to issue rows. */
function withFine(r) {
  const today = ymd();
  const end = r.return_date || today;
  const late = Math.max(0, daysBetween(r.due_date, end));
  return { ...r, overdue_days: late, current_fine: r.return_date ? r.fine : late * FINE_PER_DAY, is_overdue: !r.return_date && today > r.due_date };
}

exports.listIssues = (req, res) => {
  const { status, q } = req.query;
  const where = [], p = {};
  if (req.user.role === 'student') { where.push('i.student_id = @sid'); p.sid = req.user.student_id; }
  if (status === 'issued') where.push('i.return_date IS NULL');
  if (status === 'returned') where.push('i.return_date IS NOT NULL');
  if (status === 'overdue') where.push("i.return_date IS NULL AND i.due_date < date('now','localtime')");
  if (q) { where.push('(b.title LIKE @q OR u.name LIKE @q OR s.enrollment_no LIKE @q)'); p.q = `%${q}%`; }
  const rows = db.prepare(`SELECT i.*, b.title, b.author, b.isbn, u.name AS student_name, s.enrollment_no
    FROM book_issues i JOIN books b ON b.id = i.book_id JOIN students s ON s.id = i.student_id JOIN users u ON u.id = s.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY i.return_date IS NOT NULL, i.issue_date DESC`).all(p).map(withFine);
  res.json({ data: rows, rules: { loan_days: LOAN_DAYS, fine_per_day: FINE_PER_DAY, max_books: MAX_BOOKS } });
};

/** POST /api/library/issue { book_id, enrollment_no } */
exports.issue = (req, res) => {
  const { book_id, enrollment_no } = req.body;
  const st = db.prepare('SELECT s.id, u.name FROM students s JOIN users u ON u.id = s.user_id WHERE s.enrollment_no = ?').get(String(enrollment_no || '').trim().toUpperCase());
  if (!st) throw httpError(404, 'No student found with this enrollment number.');
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(book_id);
  if (!book) throw httpError(404, 'Book not found');
  if (book.available_copies < 1) throw httpError(400, 'No copy of this book is available right now.');
  const holding = db.prepare('SELECT COUNT(*) c FROM book_issues WHERE student_id = ? AND return_date IS NULL').get(st.id).c;
  if (holding >= MAX_BOOKS) throw httpError(400, `${st.name} already has ${MAX_BOOKS} books. Return one first.`);
  const dup = db.prepare('SELECT 1 FROM book_issues WHERE student_id = ? AND book_id = ? AND return_date IS NULL').get(st.id, book.id);
  if (dup) throw httpError(400, 'This student already has a copy of this book.');
  const today = ymd();
  db.transaction(() => {
    db.prepare('INSERT INTO book_issues (book_id, student_id, issue_date, due_date) VALUES (?,?,?,?)').run(book.id, st.id, today, addDays(today, LOAN_DAYS));
    db.prepare('UPDATE books SET available_copies = available_copies - 1 WHERE id = ?').run(book.id);
  })();
  db.logActivity(req.user.id, `Issued "${book.title}" to ${st.name}`);
  res.json({ message: `"${book.title}" issued to ${st.name}. Due on ${addDays(today, LOAN_DAYS)}.` });
};

/** POST /api/library/return/:issueId */
exports.returnBook = (req, res) => {
  const issue = db.prepare('SELECT * FROM book_issues WHERE id = ?').get(req.params.issueId);
  if (!issue) throw httpError(404, 'Issue record not found');
  if (issue.return_date) throw httpError(400, 'Book already returned.');
  const today = ymd();
  const fine = Math.max(0, daysBetween(issue.due_date, today)) * FINE_PER_DAY;
  db.transaction(() => {
    db.prepare('UPDATE book_issues SET return_date = ?, fine = ? WHERE id = ?').run(today, fine, issue.id);
    db.prepare('UPDATE books SET available_copies = available_copies + 1 WHERE id = ?').run(issue.book_id);
  })();
  db.logActivity(req.user.id, `Book returned (issue #${issue.id})${fine ? `, fine ₹${fine}` : ''}`);
  res.json({ message: fine ? `Book returned. Late fine: ₹${fine}` : 'Book returned on time. No fine.' });
};
