/**
 * server.js - entry point of the Smart College Management System
 * -----------------------------------------------------------
 *  npm start  ->  http://localhost:3000
 *
 * Request flow:  Browser -> Express middleware (security, JSON, cookies)
 *                -> /api routes -> controller -> SQLite -> JSON response
 */
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const seed = require('./db/seed');
const apiRoutes = require('./routes');
const { authenticate } = require('./middleware/auth');
const print = require('./controllers/printController');
const { notFound, errorHandler } = require('./middleware/errorHandler');

seed(); // creates demo data the first time the app runs

const app = express();
const PORT = process.env.PORT || 3000;
const VIEWS = path.join(__dirname, 'views');

// ---------- global middleware ----------
app.use(helmet({ contentSecurityPolicy: false }));   // secure HTTP headers
app.use(express.json({ limit: '1mb' }));              // parse JSON bodies
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());                               // read the login cookie
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev')); // request logging
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

// ---------- pages ----------
app.get('/', (req, res) => res.sendFile(path.join(VIEWS, 'index.html')));             // landing + login
app.get('/app', authenticate, (req, res) => res.sendFile(path.join(VIEWS, 'app.html'))); // dashboard shell (SPA)
app.get('/print/receipt/:receiptNo', authenticate, print.receipt);
app.get('/print/marksheet/:examId/:studentId', authenticate, print.marksheet);
app.get('/favicon.ico', (req, res) => res.redirect(301, '/favicon.svg'));
app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// ---------- REST API ----------
app.use('/api', apiRoutes);

// ---------- errors ----------
app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  app.listen(PORT, () => console.log(`\n  Smart College Management System running at http://localhost:${PORT}\n`));
}

module.exports = app;
