/**
 * controllers/printController.js
 * Server-rendered, print-ready pages for the fee receipt and the marksheet.
 * The browser's "Print -> Save as PDF" option turns them into PDF files.
 */
const db = require('../db');
const college = require('../config/college');
const { esc, inr, amountInWords } = require('../utils/helpers');
const { studentResult } = require('./examController');
const { SCALE } = require('../utils/grading');

const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<link rel="stylesheet" href="/css/print.css"></head><body>
<div class="toolbar no-print"><button onclick="window.print()">Print / Save as PDF</button><button class="ghost" onclick="window.close()">Close</button></div>
${body}</body></html>`;

const header = (docTitle) => `
  <header class="doc-head">
    <div class="crest">SC</div>
    <div class="college">
      <h1>${esc(college.collegeName)}</h1>
      <p>${esc(college.affiliation)}</p>
      <p>${esc(college.address)} &middot; ${esc(college.email)}</p>
    </div>
  </header>
  <div class="doc-title">${esc(docTitle)}</div>`;

exports.receipt = (req, res) => {
  const p = db.prepare(`SELECT p.*, u.name, s.enrollment_no, s.semester AS current_sem, s.guardian_name, c.code AS course_code, c.name AS course_name,
      f.semester, f.tuition_fee, f.exam_fee, f.library_fee, f.other_fee, s.id AS sid, cu.name AS collected_by_name
    FROM payments p JOIN students s ON s.id = p.student_id JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id
    JOIN fee_structures f ON f.id = p.fee_structure_id LEFT JOIN users cu ON cu.id = p.collected_by WHERE p.receipt_no = ?`).get(req.params.receiptNo);
  if (!p) return res.status(404).send('Receipt not found');
  if (req.user.role === 'student' && p.sid !== req.user.student_id) return res.status(403).send('Not allowed');
  const total = p.tuition_fee + p.exam_fee + p.library_fee + p.other_fee;
  const paidTill = db.prepare(`SELECT SUM(amount) s FROM payments WHERE student_id = ? AND fee_structure_id = ? AND status='Success' AND id <= ?`).get(p.sid, p.fee_structure_id, p.id).s;
  res.send(page(`Receipt ${p.receipt_no}`, `<main class="sheet">${header('FEE RECEIPT')}
    <section class="meta">
      <div><span>Receipt No.</span><b>${esc(p.receipt_no)}</b></div>
      <div><span>Date</span><b>${esc(p.paid_at)}</b></div>
      <div><span>Student Name</span><b>${esc(p.name)}</b></div>
      <div><span>Enrollment No.</span><b>${esc(p.enrollment_no)}</b></div>
      <div><span>Course</span><b>${esc(p.course_name)} (${esc(p.course_code)})</b></div>
      <div><span>Fee for Semester</span><b>${p.semester}</b></div>
      <div><span>Payment Mode</span><b>${esc(p.method)}</b></div>
      <div><span>Transaction ID</span><b>${esc(p.transaction_id || '—')}</b></div>
    </section>
    <table class="grid"><thead><tr><th>#</th><th>Fee Head</th><th class="r">Amount</th></tr></thead><tbody>
      <tr><td>1</td><td>Tuition Fee</td><td class="r">${inr(p.tuition_fee)}</td></tr>
      <tr><td>2</td><td>Examination Fee</td><td class="r">${inr(p.exam_fee)}</td></tr>
      <tr><td>3</td><td>Library Fee</td><td class="r">${inr(p.library_fee)}</td></tr>
      <tr><td>4</td><td>Development &amp; Other Charges</td><td class="r">${inr(p.other_fee)}</td></tr>
      <tr class="sub"><td></td><td>Total Semester Fee</td><td class="r">${inr(total)}</td></tr>
      <tr class="sub"><td></td><td>Total paid including this receipt</td><td class="r">${inr(paidTill)}</td></tr>
      <tr class="sub"><td></td><td>Balance</td><td class="r">${inr(total - paidTill)}</td></tr>
    </tbody></table>
    <div class="amount-box"><span>Amount Received</span><b>${inr(p.amount)}</b><em>${esc(amountInWords(p.amount))}</em></div>
    <div class="status ${p.status === 'Success' ? 'ok' : 'bad'}">${esc(p.status === 'Success' ? 'PAID' : p.status.toUpperCase())}</div>
    <footer class="sign"><p>${esc(p.remarks || '')}${p.collected_by_name ? ' · Collected by ' + esc(p.collected_by_name) : ''}</p>
      <div><span class="line"></span>Accounts Officer</div></footer>
    <p class="note">This is a computer generated receipt and does not need a physical signature.</p>
  </main>`));
};

exports.marksheet = (req, res) => {
  const sid = Number(req.params.studentId);
  if (req.user.role === 'student' && sid !== req.user.student_id) return res.status(403).send('Not allowed');
  let r;
  try { r = studentResult(req.params.examId, sid); } catch (e) { return res.status(404).send(e.message); }
  if (req.user.role === 'student' && !r.exam.is_published) return res.status(403).send('Result not published yet');
  const rows = r.subjects.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.code)}</td><td>${esc(s.name)}</td><td class="c">${s.credits}</td>
    <td class="c">${s.internal_marks}</td><td class="c">${s.external_marks}</td><td class="c"><b>${s.total}</b></td><td class="c">${s.grade}</td><td class="c">${s.grade_point}</td></tr>`).join('');
  res.send(page(`Marksheet ${r.student.enrollment_no}`, `<main class="sheet">${header('STATEMENT OF MARKS')}
    <p class="exam-name">${esc(r.exam.name)} &mdash; ${esc(r.exam.session)} &middot; Semester ${r.exam.semester}</p>
    <section class="meta">
      <div><span>Student Name</span><b>${esc(r.student.name)}</b></div>
      <div><span>Enrollment No.</span><b>${esc(r.student.enrollment_no)}</b></div>
      <div><span>Programme</span><b>${esc(r.student.course_name)}</b></div>
      <div><span>Father's / Guardian's Name</span><b>${esc(r.student.guardian_name || '—')}</b></div>
    </section>
    <table class="grid"><thead><tr><th>#</th><th>Code</th><th>Subject</th><th>Credits</th><th>Internal<br><small>(30)</small></th><th>External<br><small>(70)</small></th><th>Total<br><small>(100)</small></th><th>Grade</th><th>GP</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="9" class="c">No marks entered yet</td></tr>'}</tbody></table>
    <section class="summary">
      <div><span>Total Marks</span><b>${r.total} / ${r.max_marks}</b></div>
      <div><span>Percentage</span><b>${r.percentage}%</b></div>
      <div><span>Credits</span><b>${r.credits}</b></div>
      <div><span>SGPA</span><b>${r.sgpa.toFixed(2)}</b></div>
      <div><span>Result</span><b class="${r.status === 'Pass' ? 'ok' : 'bad'}">${esc(r.status)}</b></div>
    </section>
    <p class="scale">Grading: ${SCALE.map((g) => `${g.grade} (${g.min}+ = ${g.point})`).join(' &middot; ')}. SGPA = &Sigma;(Credits &times; Grade Point) / &Sigma;Credits.</p>
    <footer class="sign three"><div><span class="line"></span>Prepared by</div><div><span class="line"></span>Checked by</div><div><span class="line"></span>Controller of Examinations</div></footer>
    <p class="note">${r.exam.is_published ? '' : 'PROVISIONAL &mdash; result not yet published. '}Generated on ${new Date().toLocaleDateString('en-IN')}.</p>
  </main>`));
};
