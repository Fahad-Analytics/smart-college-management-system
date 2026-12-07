/**
 * middleware/validate.js
 * Tiny validation helper: required(['name','email']) returns middleware that
 * rejects the request with 400 if any of the listed fields is empty.
 */
function required(fields) {
  return (req, res, next) => {
    const missing = fields.filter((f) => req.body[f] === undefined || req.body[f] === null || String(req.body[f]).trim() === '');
    if (missing.length) return res.status(400).json({ error: `Please fill the required field(s): ${missing.join(', ')}` });
    next();
  };
}

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ''));
const isPhone = (v) => !v || /^[6-9]\d{9}$/.test(String(v));

module.exports = { required, isEmail, isPhone };
