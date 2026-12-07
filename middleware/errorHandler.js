/**
 * middleware/errorHandler.js
 * Central place where every thrown error ends up. SQLite constraint errors are
 * converted to friendly messages instead of crashing the server.
 */
function notFound(req, res) {
  if (req.originalUrl.startsWith('/api/')) return res.status(404).json({ error: 'API route not found' });
  res.status(404).sendFile(require('path').join(__dirname, '..', 'views', '404.html'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';
  if (err.code && String(err.code).startsWith('SQLITE_CONSTRAINT')) {
    status = 400;
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') message = 'A record with the same unique value already exists (' + (message.split(': ')[1] || 'duplicate') + ').';
    else if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') message = 'This record is linked with other data and cannot be changed or removed.';
    else if (err.code === 'SQLITE_CONSTRAINT_CHECK') message = 'One of the values is outside the allowed range.';
  }
  if (status >= 500) console.error(err);
  res.status(status).json({ error: message });
}

/** Helper to throw an error with an HTTP status from controllers. */
function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

module.exports = { notFound, errorHandler, httpError };
