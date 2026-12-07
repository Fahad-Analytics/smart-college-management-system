/**
 * db/index.js
 * -----------------------------------------------------------
 * Opens (or creates) the SQLite database file and makes sure
 * all tables exist. better-sqlite3 is synchronous, which keeps
 * the controller code short and easy to read.
 */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'college.db');

if (!fs.existsSync(path.dirname(DB_FILE))) fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');   // better concurrency for reads + writes
db.pragma('foreign_keys = ON');    // enforce relationships

// Create tables from schema.sql (all statements use IF NOT EXISTS)
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

/** Small helper to write an entry to the activity log. */
db.logActivity = (userId, action) => {
  try {
    db.prepare('INSERT INTO activity_log (user_id, action) VALUES (?, ?)').run(userId || null, action);
  } catch (e) { /* logging must never break a request */ }
};

module.exports = db;
module.exports.DB_FILE = DB_FILE;
