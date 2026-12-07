/**
 * middleware/auth.js
 * -----------------------------------------------------------
 * Authentication  = "who are you?"  -> verifies the JWT stored in an httpOnly cookie.
 * Authorization   = "what can you do?" -> checks the user's role (admin / teacher / student).
 */
const jwt = require('jsonwebtoken');
const db = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'scms-dev-secret-change-me';
const COOKIE_NAME = 'scms_token';
const TOKEN_AGE_HOURS = 8;

/** Creates a signed token that carries only the user id and role. */
function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: `${TOKEN_AGE_HOURS}h` });
}

/** Loads the full profile (with student / teacher id) for a user id. */
function loadUser(id) {
  const user = db.prepare('SELECT id, name, email, role, phone, is_active FROM users WHERE id = ?').get(id);
  if (!user || !user.is_active) return null;
  if (user.role === 'student') {
    const s = db.prepare(`SELECT s.id, s.enrollment_no, s.semester, s.course_id, c.code AS course_code
                          FROM students s JOIN courses c ON c.id = s.course_id WHERE s.user_id = ?`).get(id);
    Object.assign(user, { student_id: s?.id, enrollment_no: s?.enrollment_no, semester: s?.semester, course_id: s?.course_id, course_code: s?.course_code });
  }
  if (user.role === 'teacher') {
    const t = db.prepare('SELECT id, employee_id, department, designation FROM teachers WHERE user_id = ?').get(id);
    Object.assign(user, { teacher_id: t?.id, employee_id: t?.employee_id, department: t?.department, designation: t?.designation });
  }
  return user;
}

/** Reads the token from the cookie (browser) or Authorization header (API clients / testing). */
function readToken(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) return req.cookies[COOKIE_NAME];
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

/** Middleware: blocks the request unless a valid token is present. */
function authenticate(req, res, next) {
  const token = readToken(req);
  if (!token) return deny(req, res, 401, 'Please log in to continue.');
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = loadUser(payload.id);
    if (!user) return deny(req, res, 401, 'Account not found or disabled.');
    req.user = user;
    next();
  } catch (err) {
    return deny(req, res, 401, 'Session expired. Please log in again.');
  }
}

/** Middleware factory: allow only the given roles, e.g. authorize('admin', 'teacher'). */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return deny(req, res, 403, 'You do not have permission to perform this action.');
    }
    next();
  };
}

/** API calls get JSON errors; normal page requests are redirected to the login page. */
function deny(req, res, status, message) {
  if (req.originalUrl.startsWith('/api/')) return res.status(status).json({ error: message });
  return res.redirect('/?login=1');
}

module.exports = { authenticate, authorize, signToken, loadUser, COOKIE_NAME, TOKEN_AGE_HOURS };
