/**
 * controllers/feeController.js
 * Fee structure, online payment through a simulated (mock) gateway,
 * counter payments recorded by admin, receipts and due list.
 *
 * Mock gateway flow:
 *   1. POST /api/fees/checkout          -> creates an "order" (like Razorpay order id)
 *   2. Student fills card / UPI on the gateway screen
 *   3. POST /api/fees/checkout/:id/confirm -> verifies and saves the payment, returns receipt no.
 *   Test card 4000 0000 0000 0002 or UPI "fail@upi" simulate a FAILED payment.
 */
const crypto = require('crypto');
const db = require('../db');
const { httpError } = require('../middleware/errorHandler');
const { receiptNo } = require('../utils/helpers');

const orders = new Map(); // in-memory pending orders (expire after 15 minutes)

const FEE_TOTAL = '(f.tuition_fee + f.exam_fee + f.library_fee + f.other_fee)';

// ---------------- Fee structures ----------------
exports.listStructures = (req, res) => {
  const rows = db.prepare(`SELECT f.*, ${FEE_TOTAL} AS total, c.code AS course_code, c.name AS course_name
    FROM fee_structures f JOIN courses c ON c.id = f.course_id ORDER BY c.id, f.semester`).all();
  res.json({ data: rows });
};

exports.saveStructure = (req, res) => {
  const b = req.body;
  if (!b.course_id || !b.semester) throw httpError(400, 'Course and semester are required.');
  const vals = [Number(b.tuition_fee) || 0, Number(b.exam_fee) || 0, Number(b.library_fee) || 0, Number(b.other_fee) || 0, b.due_date || null];
  if (req.params.id) {
    db.prepare('UPDATE fee_structures SET course_id=?, semester=?, tuition_fee=?, exam_fee=?, library_fee=?, other_fee=?, due_date=? WHERE id=?')
      .run(b.course_id, b.semester, ...vals, req.params.id);
    return res.json({ message: 'Fee structure updated' });
  }
  const id = db.prepare('INSERT INTO fee_structures (course_id, semester, tuition_fee, exam_fee, library_fee, other_fee, due_date) VALUES (?,?,?,?,?,?,?)')
    .run(b.course_id, b.semester, ...vals).lastInsertRowid;
  db.logActivity(req.user.id, 'Added a new fee structure');
  res.status(201).json({ message: 'Fee structure created', id });
};

exports.removeStructure = (req, res) => {
  db.prepare('DELETE FROM fee_structures WHERE id = ?').run(req.params.id);
  res.json({ message: 'Fee structure deleted' });
};

// ---------------- Student fee account ----------------
/** Returns every semester fee (1..current) with paid and balance amounts. */
function feeAccount(studentId) {
  const st = db.prepare(`SELECT s.*, u.name, c.code AS course_code FROM students s JOIN users u ON u.id = s.user_id
    JOIN courses c ON c.id = s.course_id WHERE s.id = ?`).get(studentId);
  if (!st) throw httpError(404, 'Student not found');
  const fees = db.prepare(`SELECT f.*, ${FEE_TOTAL} AS total,
      COALESCE((SELECT SUM(amount) FROM payments p WHERE p.fee_structure_id = f.id AND p.student_id = @sid AND p.status = 'Success'), 0) AS paid
    FROM fee_structures f WHERE f.course_id = @cid AND f.semester <= @sem ORDER BY f.semester`).all({ sid: st.id, cid: st.course_id, sem: st.semester });
  fees.forEach((f) => (f.balance = Math.max(0, f.total - f.paid)));
  const payments = db.prepare(`SELECT p.*, f.semester FROM payments p JOIN fee_structures f ON f.id = p.fee_structure_id
    WHERE p.student_id = ? ORDER BY p.paid_at DESC`).all(st.id);
  const totalDue = fees.reduce((a, f) => a + f.balance, 0);
  return { student: { id: st.id, name: st.name, enrollment_no: st.enrollment_no, course_code: st.course_code, semester: st.semester }, fees, payments, total_due: totalDue };
}

exports.my = (req, res) => res.json(feeAccount(req.user.student_id));
exports.forStudent = (req, res) => res.json(feeAccount(req.params.id));

// ---------------- Mock payment gateway ----------------
exports.checkout = (req, res) => {
  const { fee_structure_id } = req.body;
  const amount = Math.round(Number(req.body.amount));
  const acc = feeAccount(req.user.student_id);
  const fee = acc.fees.find((f) => f.id === Number(fee_structure_id));
  if (!fee) throw httpError(400, 'Invalid fee selected.');
  if (!amount || amount < 1) throw httpError(400, 'Enter a valid amount.');
  if (amount > fee.balance) throw httpError(400, `Amount cannot be more than the balance of ₹${fee.balance}.`);
  const orderId = 'order_' + crypto.randomBytes(6).toString('hex');
  orders.set(orderId, { orderId, studentId: req.user.student_id, feeId: fee.id, amount, semester: fee.semester, created: Date.now() });
  res.json({ order_id: orderId, amount, currency: 'INR', semester: fee.semester, merchant: 'Avviare Educational Hub', student: acc.student });
};

exports.confirm = (req, res) => {
  const order = orders.get(req.params.orderId);
  if (!order || order.studentId !== req.user.student_id) throw httpError(404, 'Payment session not found. Please start again.');
  if (Date.now() - order.created > 15 * 60 * 1000) { orders.delete(order.orderId); throw httpError(400, 'Payment session expired.'); }
  const { method, card_number, upi_id, bank } = req.body;
  if (!['Credit Card', 'Debit Card', 'UPI', 'Net Banking'].includes(method)) throw httpError(400, 'Choose a payment method.');
  const digits = String(card_number || '').replace(/\s/g, '');
  if (method.includes('Card') && !/^\d{16}$/.test(digits)) throw httpError(400, 'Card number must have 16 digits.');
  if (method === 'UPI' && !/^[\w.-]+@[\w]+$/.test(upi_id || '')) throw httpError(400, 'Enter a valid UPI ID, e.g. name@okaxis');
  if (method === 'Net Banking' && !bank) throw httpError(400, 'Select your bank.');

  const failed = digits === '4000000000000002' || upi_id === 'fail@upi';
  const txn = 'TXN' + Date.now().toString().slice(-9);
  orders.delete(order.orderId);
  if (failed) {
    return res.status(402).json({ status: 'Failed', transaction_id: txn, error: 'Payment declined by bank (simulated failure). No money was deducted.' });
  }
  const info = db.transaction(() => {
    const id = db.prepare(`INSERT INTO payments (receipt_no, student_id, fee_structure_id, amount, method, transaction_id, status, remarks)
      VALUES (?,?,?,?,?,?, 'Success', ?)`).run('TEMP-' + txn, order.studentId, order.feeId, order.amount, method, txn,
      method.includes('Card') ? `Card ending ${digits.slice(-4)}` : method === 'UPI' ? `UPI ${upi_id}` : `Net Banking - ${bank}`).lastInsertRowid;
    const rno = receiptNo(id);
    db.prepare('UPDATE payments SET receipt_no = ? WHERE id = ?').run(rno, id);
    return { id, rno };
  })();
  db.logActivity(req.user.id, `${req.user.name} paid ₹${order.amount} online (${method})`);
  res.json({ status: 'Success', receipt_no: info.rno, transaction_id: txn, amount: order.amount });
};

// ---------------- Admin: counter payment ----------------
exports.recordPayment = (req, res) => {
  const { student_id, fee_structure_id, method, remarks } = req.body;
  const amount = Math.round(Number(req.body.amount));
  const acc = feeAccount(student_id);
  const fee = acc.fees.find((f) => f.id === Number(fee_structure_id));
  if (!fee) throw httpError(400, 'Selected fee does not belong to this student.');
  if (!amount || amount < 1 || amount > fee.balance) throw httpError(400, `Amount must be between ₹1 and ₹${fee.balance}.`);
  const id = db.prepare(`INSERT INTO payments (receipt_no, student_id, fee_structure_id, amount, method, status, remarks, collected_by)
    VALUES (?,?,?,?,?, 'Success', ?, ?)`).run('TEMP-' + Date.now(), student_id, fee.id, amount, method || 'Cash', remarks || 'Paid at accounts counter', req.user.id).lastInsertRowid;
  const rno = receiptNo(id);
  db.prepare('UPDATE payments SET receipt_no = ? WHERE id = ?').run(rno, id);
  db.logActivity(req.user.id, `Recorded ₹${amount} ${method || 'Cash'} payment for ${acc.student.name} (${rno})`);
  res.status(201).json({ message: 'Payment recorded', receipt_no: rno });
};

exports.listPayments = (req, res) => {
  const { q, method, from, to } = req.query;
  const where = [], p = {};
  if (q) { where.push('(u.name LIKE @q OR s.enrollment_no LIKE @q OR p.receipt_no LIKE @q OR p.transaction_id LIKE @q)'); p.q = `%${q}%`; }
  if (method) { where.push('p.method = @method'); p.method = method; }
  if (from) { where.push('date(p.paid_at) >= @from'); p.from = from; }
  if (to) { where.push('date(p.paid_at) <= @to'); p.to = to; }
  const rows = db.prepare(`SELECT p.*, u.name, s.enrollment_no, c.code AS course_code, f.semester
    FROM payments p JOIN students s ON s.id = p.student_id JOIN users u ON u.id = s.user_id
    JOIN courses c ON c.id = s.course_id JOIN fee_structures f ON f.id = p.fee_structure_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.paid_at DESC LIMIT 500`).all(p);
  res.json({ data: rows, total_amount: rows.reduce((a, r) => a + (r.status === 'Success' ? r.amount : 0), 0) });
};

/** Students who still owe money for their CURRENT semester. */
exports.dues = (req, res) => {
  const { course_id, semester } = req.query;
  const where = [], p = {};
  if (course_id) { where.push('s.course_id = @course_id'); p.course_id = course_id; }
  if (semester) { where.push('s.semester = @semester'); p.semester = semester; }
  const rows = db.prepare(`SELECT s.id, s.enrollment_no, u.name, u.phone, c.code AS course_code, s.semester, f.id AS fee_structure_id, f.due_date,
      ${FEE_TOTAL} AS total,
      COALESCE((SELECT SUM(amount) FROM payments p WHERE p.student_id = s.id AND p.fee_structure_id = f.id AND p.status = 'Success'), 0) AS paid
    FROM students s JOIN users u ON u.id = s.user_id JOIN courses c ON c.id = s.course_id
    JOIN fee_structures f ON f.course_id = s.course_id AND f.semester = s.semester
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.id, s.semester, s.enrollment_no`).all(p)
    .map((r) => ({ ...r, balance: r.total - r.paid }))
    .filter((r) => r.balance > 0);
  res.json({ data: rows, total_due: rows.reduce((a, r) => a + r.balance, 0) });
};

exports.stats = (req, res) => {
  const collected = db.prepare(`SELECT COALESCE(SUM(amount),0) v FROM payments WHERE status='Success'`).get().v;
  const byMonth = db.prepare(`SELECT strftime('%Y-%m', paid_at) AS month, SUM(amount) AS amount FROM payments WHERE status='Success'
    AND paid_at >= date('now','localtime','-11 months','start of month') GROUP BY month ORDER BY month`).all();
  const byMethod = db.prepare(`SELECT method, SUM(amount) AS amount, COUNT(*) AS count FROM payments WHERE status='Success' GROUP BY method ORDER BY amount DESC`).all();
  res.json({ collected, by_month: byMonth, by_method: byMethod });
};

exports.feeAccount = feeAccount;
