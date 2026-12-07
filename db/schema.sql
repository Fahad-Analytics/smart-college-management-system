-- =============================================================
--  Smart College Management System - Database Schema (SQLite)
--  Every table uses an INTEGER PRIMARY KEY (auto increment) and
--  FOREIGN KEYs to keep the data consistent.
-- =============================================================

PRAGMA foreign_keys = ON;

-- 1. Login accounts for all three roles
CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT    NOT NULL,
  email          TEXT    NOT NULL UNIQUE,
  password_hash  TEXT    NOT NULL,
  role           TEXT    NOT NULL CHECK (role IN ('admin','teacher','student')),
  phone          TEXT,
  is_active      INTEGER NOT NULL DEFAULT 1,
  last_login     TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 2. Courses / programmes offered (BCA, BBA, B.Com ...)
CREATE TABLE IF NOT EXISTS courses (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  code             TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  department       TEXT NOT NULL,
  duration_years   INTEGER NOT NULL DEFAULT 3,
  total_semesters  INTEGER NOT NULL DEFAULT 6,
  intake           INTEGER NOT NULL DEFAULT 60
);

-- 3. Teacher profile (one-to-one with users)
CREATE TABLE IF NOT EXISTS teachers (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  employee_id    TEXT    NOT NULL UNIQUE,
  department     TEXT    NOT NULL,
  designation    TEXT    NOT NULL,
  qualification  TEXT,
  joining_date   TEXT,
  salary         INTEGER
);

-- 4. Student profile (one-to-one with users)
CREATE TABLE IF NOT EXISTS students (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  enrollment_no   TEXT    NOT NULL UNIQUE,
  roll_no         TEXT,
  course_id       INTEGER NOT NULL REFERENCES courses(id),
  semester        INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 10),
  section         TEXT    DEFAULT 'A',
  gender          TEXT    CHECK (gender IN ('Male','Female','Other')),
  dob             TEXT,
  guardian_name   TEXT,
  guardian_phone  TEXT,
  address         TEXT,
  city            TEXT,
  admission_year  INTEGER
);

-- 5. Subjects taught in a course and semester
CREATE TABLE IF NOT EXISTS subjects (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT    NOT NULL UNIQUE,
  name        TEXT    NOT NULL,
  course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  semester    INTEGER NOT NULL,
  credits     INTEGER NOT NULL DEFAULT 4,
  type        TEXT    NOT NULL DEFAULT 'Theory' CHECK (type IN ('Theory','Practical')),
  teacher_id  INTEGER REFERENCES teachers(id) ON DELETE SET NULL
);

-- 6. Daily attendance, one row per student per subject per date
CREATE TABLE IF NOT EXISTS attendance (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date        TEXT    NOT NULL,
  status      TEXT    NOT NULL CHECK (status IN ('P','A','L')),
  marked_by   INTEGER REFERENCES users(id),
  UNIQUE (subject_id, student_id, date)
);

-- 7. Fee structure per course + semester
CREATE TABLE IF NOT EXISTS fee_structures (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id    INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  semester     INTEGER NOT NULL,
  tuition_fee  INTEGER NOT NULL DEFAULT 0,
  exam_fee     INTEGER NOT NULL DEFAULT 0,
  library_fee  INTEGER NOT NULL DEFAULT 0,
  other_fee    INTEGER NOT NULL DEFAULT 0,
  due_date     TEXT,
  UNIQUE (course_id, semester)
);

-- 8. Fee payments (online through mock gateway, or cash/cheque at counter)
CREATE TABLE IF NOT EXISTS payments (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_no        TEXT    NOT NULL UNIQUE,
  student_id        INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  fee_structure_id  INTEGER NOT NULL REFERENCES fee_structures(id),
  amount            INTEGER NOT NULL CHECK (amount > 0),
  method            TEXT    NOT NULL,
  transaction_id    TEXT,
  status            TEXT    NOT NULL DEFAULT 'Success' CHECK (status IN ('Success','Failed','Pending')),
  remarks           TEXT,
  collected_by      INTEGER REFERENCES users(id),
  paid_at           TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 9. Examinations (mid-term, end-term ...)
CREATE TABLE IF NOT EXISTS exams (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  course_id     INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  semester      INTEGER NOT NULL,
  session       TEXT    NOT NULL,
  start_date    TEXT,
  is_published  INTEGER NOT NULL DEFAULT 0
);

-- 10. Marks of a student in a subject for an exam (internal 30 + external 70)
CREATE TABLE IF NOT EXISTS marks (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id         INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id      INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id      INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  internal_marks  REAL NOT NULL DEFAULT 0 CHECK (internal_marks BETWEEN 0 AND 30),
  external_marks  REAL NOT NULL DEFAULT 0 CHECK (external_marks BETWEEN 0 AND 70),
  entered_by      INTEGER REFERENCES users(id),
  UNIQUE (exam_id, student_id, subject_id)
);

-- 11. Notice board
CREATE TABLE IF NOT EXISTS notices (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT 'General',
  audience    TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all','student','teacher')),
  is_pinned   INTEGER NOT NULL DEFAULT 0,
  created_by  INTEGER REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 12. Weekly timetable
CREATE TABLE IF NOT EXISTS timetable (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  semester    INTEGER NOT NULL,
  day         INTEGER NOT NULL CHECK (day BETWEEN 1 AND 6),   -- 1 = Monday
  period      INTEGER NOT NULL CHECK (period BETWEEN 1 AND 8),
  start_time  TEXT NOT NULL,
  end_time    TEXT NOT NULL,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  room        TEXT,
  UNIQUE (course_id, semester, day, period)
);

-- 13. Library catalogue
CREATE TABLE IF NOT EXISTS books (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  isbn              TEXT UNIQUE,
  title             TEXT NOT NULL,
  author            TEXT NOT NULL,
  publisher         TEXT,
  category          TEXT,
  total_copies      INTEGER NOT NULL DEFAULT 1,
  available_copies  INTEGER NOT NULL DEFAULT 1,
  shelf             TEXT
);

-- 14. Library issue / return register
CREATE TABLE IF NOT EXISTS book_issues (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id      INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  student_id   INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  issue_date   TEXT NOT NULL,
  due_date     TEXT NOT NULL,
  return_date  TEXT,
  fine         INTEGER NOT NULL DEFAULT 0
);

-- 15. Leave applications (students and teachers)
CREATE TABLE IF NOT EXISTS leave_requests (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type   TEXT NOT NULL DEFAULT 'Casual',
  from_date    TEXT NOT NULL,
  to_date      TEXT NOT NULL,
  reason       TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Approved','Rejected')),
  reviewed_by  INTEGER REFERENCES users(id),
  review_note  TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- 16. Activity log shown on the admin dashboard
CREATE TABLE IF NOT EXISTS activity_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- Helpful indexes for frequent searches
CREATE INDEX IF NOT EXISTS idx_students_course   ON students(course_id, semester);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date    ON attendance(date);
CREATE INDEX IF NOT EXISTS idx_payments_student   ON payments(student_id);
CREATE INDEX IF NOT EXISTS idx_marks_student      ON marks(student_id);
