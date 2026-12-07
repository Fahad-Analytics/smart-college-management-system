/**
 * controllers/reportController.js
 * Export important data as CSV files that open directly in MS Excel / Google Sheets.
 */
const db = require('../db');
const { toCSV, ymd } = require('../utils/helpers');
const { httpError } = require('../middleware/errorHandler');

const REPORTS = {
  students: {
    title: 'Student list',
    sql: `SELECT s.enrollment_no AS "Enrollment No", u.name AS "Name", c.code AS "Course", s.semester AS "Semester", s.section AS "Section",
      s.gender AS "Gender", s.dob AS "DOB", u.email AS "Email", u.phone AS "Phone", s.guardian_name AS "Guardian", s.city AS "City"
      FROM students s JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id ORDER BY c.id, s.semester, s.enrollment_no`,
  },
  teachers: {
    title: 'Teacher list',
    sql: `SELECT t.employee_id AS "Employee ID", u.name AS "Name", t.department AS "Department", t.designation AS "Designation",
      t.qualification AS "Qualification", t.joining_date AS "Joining Date", u.email AS "Email", u.phone AS "Phone" FROM teachers t JOIN users u ON u.id = t.user_id ORDER BY t.employee_id`,
  },
  attendance: {
    title: 'Attendance summary',
    sql: `SELECT s.enrollment_no AS "Enrollment No", u.name AS "Name", c.code AS "Course", s.semester AS "Semester",
      COUNT(a.id) AS "Classes Held", SUM(a.status IN ('P','L')) AS "Attended",
      ROUND(100.0 * SUM(a.status IN ('P','L')) / COUNT(a.id), 1) AS "Percentage",
      CASE WHEN 100.0 * SUM(a.status IN ('P','L')) / COUNT(a.id) < 75 THEN 'SHORT' ELSE 'OK' END AS "Remark"
      FROM students s JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id JOIN attendance a ON a.student_id = s.id
      GROUP BY s.id ORDER BY c.id, s.semester, s.enrollment_no`,
  },
  payments: {
    title: 'Fee collection',
    sql: `SELECT p.receipt_no AS "Receipt No", p.paid_at AS "Date", s.enrollment_no AS "Enrollment No", u.name AS "Name", c.code AS "Course",
      f.semester AS "Fee Semester", p.amount AS "Amount", p.method AS "Method", p.transaction_id AS "Transaction ID", p.status AS "Status"
      FROM payments p JOIN students s ON s.id = p.student_id JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id
      JOIN fee_structures f ON f.id = p.fee_structure_id ORDER BY p.paid_at DESC`,
  },
  dues: {
    title: 'Fee due list',
    sql: `SELECT * FROM (SELECT s.enrollment_no AS "Enrollment No", u.name AS "Name", c.code AS "Course", s.semester AS "Semester", u.phone AS "Phone",
      (f.tuition_fee + f.exam_fee + f.library_fee + f.other_fee) AS "Total Fee",
      COALESCE((SELECT SUM(amount) FROM payments p WHERE p.student_id = s.id AND p.fee_structure_id = f.id AND p.status = 'Success'), 0) AS "Paid"
      FROM students s JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id
      JOIN fee_structures f ON f.course_id = s.course_id AND f.semester = s.semester)
      WHERE "Total Fee" > "Paid" ORDER BY "Course", "Semester"`,
    map: (r) => ({ ...r, Balance: r['Total Fee'] - r.Paid }),
  },
  results: {
    title: 'Marks register',
    sql: `SELECT e.name || ' (' || e.session || ')' AS "Exam", c.code AS "Course", e.semester AS "Semester", s.enrollment_no AS "Enrollment No", u.name AS "Name",
      sub.code AS "Subject Code", sub.name AS "Subject", m.internal_marks AS "Internal (30)", m.external_marks AS "External (70)",
      (m.internal_marks + m.external_marks) AS "Total (100)"
      FROM marks m JOIN exams e ON e.id = m.exam_id JOIN courses c ON c.id = e.course_id JOIN students s ON s.id = m.student_id
      JOIN users u ON u.id = s.user_id JOIN subjects sub ON sub.id = m.subject_id ORDER BY e.id, s.enrollment_no, sub.code`,
  },
  library: {
    title: 'Library issue register',
    sql: `SELECT b.title AS "Book", b.author AS "Author", s.enrollment_no AS "Enrollment No", u.name AS "Student", i.issue_date AS "Issued On",
      i.due_date AS "Due Date", COALESCE(i.return_date, 'Not returned') AS "Returned On", i.fine AS "Fine"
      FROM book_issues i JOIN books b ON b.id = i.book_id JOIN students s ON s.id = i.student_id JOIN users u ON u.id = s.user_id ORDER BY i.issue_date DESC`,
  },
};

exports.list = (req, res) => {
  res.json({ data: Object.entries(REPORTS).map(([key, r]) => ({ key, title: r.title, rows: db.prepare(`SELECT COUNT(*) c FROM (${r.sql})`).get().c })) });
};

exports.download = (req, res) => {
  const rep = REPORTS[req.params.type];
  if (!rep) throw httpError(404, 'Unknown report');
  let rows = db.prepare(rep.sql).all();
  if (rep.map) rows = rows.map(rep.map);
  db.logActivity(req.user.id, `Exported ${rep.title} (CSV)`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}_${ymd()}.csv"`);
  res.send('\uFEFF' + toCSV(rows)); // BOM so Excel shows ₹ and Hindi names correctly
};
