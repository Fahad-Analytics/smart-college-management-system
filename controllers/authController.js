/**
 * controllers/authController.js
 * Login, logout, "who am I" and change password.
 * Passwords are never stored in plain text: bcrypt.compareSync() checks the
 * typed password against the stored hash.
 */
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, loadUser, COOKIE_NAME, TOKEN_AGE_HOURS } = require('../middleware/auth');
const { httpError } = require('../middleware/errorHandler');

// very small brute-force protection: 8 wrong attempts per email -> wait 5 minutes
const failed = new Map();

exports.login = (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = req.body.role; // optional: the role tab chosen on the login page

  const f = failed.get(email);
  if (f && f.count >= 8 && Date.now() - f.time < 5 * 60 * 1000) {
    throw httpError(429, 'Too many wrong attempts. Please try again after 5 minutes.');
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    failed.set(email, { count: (f?.count || 0) + 1, time: Date.now() });
    throw httpError(401, 'Invalid email or password.');
  }
  if (!user.is_active) throw httpError(403, 'Your account has been disabled. Contact the college office.');
  if (role && role !== user.role) throw httpError(403, `This account is a ${user.role} account. Please choose the "${user.role}" tab.`);

  failed.delete(email);
  db.prepare("UPDATE users SET last_login = datetime('now','localtime') WHERE id = ?").run(user.id);

  const token = signToken(user);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,        // JavaScript in the page cannot read it (protects from XSS)
    sameSite: 'lax',       // basic CSRF protection
    secure: process.env.NODE_ENV === 'production',
    maxAge: TOKEN_AGE_HOURS * 60 * 60 * 1000,
  });
  res.json({ message: 'Login successful', user: loadUser(user.id), token });
};

exports.logout = (req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ message: 'Logged out' });
};

exports.me = (req, res) => res.json({ user: req.user });

exports.changePassword = (req, res) => {
  const { current_password, new_password } = req.body;
  if (!new_password || new_password.length < 6) throw httpError(400, 'New password must be at least 6 characters long.');
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(String(current_password || ''), row.password_hash)) throw httpError(400, 'Current password is incorrect.');
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(new_password, 10), req.user.id);
  db.logActivity(req.user.id, `${req.user.name} changed their password`);
  res.json({ message: 'Password changed successfully' });
};

exports.updateProfile = (req, res) => {
  const { name, phone } = req.body;
  if (!name) throw httpError(400, 'Name is required.');
  db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(name, phone || null, req.user.id);
  res.json({ message: 'Profile updated', user: loadUser(req.user.id) });
};
