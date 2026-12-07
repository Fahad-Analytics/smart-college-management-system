# Smart College Management System (SmartCampus)

A complete web-based ERP for a college: **students, teachers, courses, attendance, online fees, exams & results, timetable, notice board, library and leave** — with separate portals for **Admin, Teacher and Student**.

BCA Minor Project · Department of CS & IT · Avviare Educational Hub, Sector 62, Noida (Glocal University, Saharanpur)

---

## Tech stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 22+ (LTS) |
| Server / REST API | Express.js 4 |
| Database | SQLite (file database) using `better-sqlite3` |
| Authentication | JWT stored in an httpOnly cookie, passwords hashed with `bcryptjs` |
| Security | `helmet` headers, role-based middleware, parameterised SQL queries |
| Front-end | HTML5, Tailwind CSS (pre-built), vanilla JavaScript (ES modules) |
| Charts & motion | Chart.js, GSAP, AOS (scroll reveal), Lucide icons |
| Fonts | Plus Jakarta Sans, Fraunces, JetBrains Mono (bundled locally, works offline) |

## Quick start

```bash
# 1. install dependencies (needs Node.js 22 or newer)
npm install

# 2. start the server (creates the database with demo data on first run)
npm start

# 3. open in the browser
http://localhost:3000
```

The included `.npmrc` tells npm to use the ready-made SQLite binaries that come with `better-sqlite3` (Windows, macOS and Linux), so no C++ build tools are needed.

Other commands:

```bash
npm run seed       # wipe the database and load fresh demo data
npm test           # run the automated API test suite (51 test cases)
npm run dev        # auto-restart on file changes (Node --watch)
npm run build:css  # rebuild Tailwind CSS after changing classes (dev only)
```

## Demo logins

| Role | Email | Password |
|---|---|---|
| Admin | `admin@college.edu` | `Admin@123` |
| Teacher | `teacher@college.edu` (Dr. Neha Sharma) | `Teacher@123` |
| Student | `student@college.edu` (Aarav Gupta, BCA Sem 5) | `Student@123` |

All other seeded teachers use `Teacher@123` and all seeded students use `Student@123`
(e.g. `rohit.verma@college.edu`). On the login page, choose the role tab and click **Use demo account**.

**Mock payment gateway (CampusPay):** any 16-digit card / UPI ID succeeds. Card `4000 0000 0000 0002` or UPI `fail@upi` simulates a failed payment. No real money is involved.

## Features

**Admin** – dashboard with live stats and charts · student CRUD with search and course/semester/gender filters · teacher CRUD · courses & subjects with teacher assignment · attendance overview and below-75% list · fee structure, payment register, due list and counter payments with receipts · exams, results analysis, publish/unpublish, printable marksheets · weekly timetable editor with teacher-clash check · notice board · library catalogue, issue/return with late fine · leave approval · CSV reports.

**Teacher** – today's classes · mark attendance (P / A / L) subject-wise for any date · marks entry with live total and grade · own students · own timetable · post notices for students · apply for leave and approve student leave.

**Student** – attendance percentage per subject with low-attendance alerts and "classes needed" · pay fees online and download receipts · results with grade, SGPA and marksheet · timetable · notices · issued books and fines · leave requests.

**Everyone** – dark / light theme, responsive layout (mobile to desktop), profile and password change, smooth animations.

## Folder structure

```
smart-college-management-system/
├── server.js               # entry point: middleware, pages, API, error handling
├── package.json
├── config/college.js        # college name/address printed on receipts
├── db/
│   ├── schema.sql           # 16 tables with keys and constraints
│   ├── index.js             # opens SQLite and creates tables
│   └── seed.js              # realistic demo data (Indian names, courses, fees ...)
├── middleware/
│   ├── auth.js              # JWT authentication + role authorization
│   ├── errorHandler.js      # 404 + central error handler
│   └── validate.js          # small validation helpers
├── routes/                  # one router per module, mounted in routes/index.js
├── controllers/             # business logic + SQL for each module
├── utils/
│   ├── grading.js           # grade, grade point and SGPA calculation
│   └── helpers.js           # dates, CSV, money in words, receipt numbers
├── views/
│   ├── index.html           # animated landing + login page
│   ├── app.html             # dashboard shell (single-page app)
│   └── 404.html
├── public/
│   ├── css/app.css          # compiled Tailwind CSS
│   ├── css/print.css        # receipt / marksheet print layout
│   ├── js/landing.js        # landing page animations and login
│   ├── js/app.js            # sidebar, theme, hash router
│   ├── js/core/             # api.js, ui.js (modals, tables, toasts), state.js
│   ├── js/pages/            # one file per screen (dashboard, students, fees ...)
│   ├── vendor/              # Chart.js, GSAP, AOS, Lucide (offline copies)
│   └── fonts/, img/
├── src/input.css            # Tailwind source (design system)
├── tailwind.config.js
└── tests/api.test.js        # automated end-to-end API tests
```

## REST API (summary)

| Method | Endpoint | Who |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/logout` | all |
| GET | `/api/dashboard/admin` · `/teacher` · `/student` | by role |
| GET/POST/PUT/DELETE | `/api/students`, `/api/teachers`, `/api/courses`, `/api/subjects` | admin (teacher read) |
| GET/POST | `/api/attendance/sheet`, `/api/attendance`, `/api/attendance/my`, `/api/attendance/low` | teacher / student / admin |
| GET/POST | `/api/fees/my`, `/api/fees/checkout`, `/api/fees/checkout/:id/confirm`, `/api/fees/payments`, `/api/fees/dues` | student / admin |
| GET/POST | `/api/exams`, `/api/exams/:id/sheet`, `/api/exams/:id/marks`, `/api/exams/:id/publish`, `/api/exams/my-results` | admin / teacher / student |
| GET/POST | `/api/notices`, `/api/timetable`, `/api/library/*`, `/api/leaves/*` | by role |
| GET | `/api/reports/:type.csv` | admin |
| GET | `/print/receipt/:no`, `/print/marksheet/:exam/:student` | owner / admin |

## Push to GitHub

```bash
git init
git add .
git commit -m "Smart College Management System - BCA minor project"
git branch -M main
git remote add origin https://github.com/<your-username>/smart-college-management-system.git
git push -u origin main
```

`node_modules/` and the database file are ignored; anyone who clones the repo runs `npm install && npm start` and gets fresh demo data.

## Notes

* Change `JWT_SECRET` (see `.env.example`) before deploying anywhere public.
* The payment gateway is a simulation for academic demonstration. A real gateway (Razorpay / PayU) can replace `controllers/feeController.js → checkout/confirm`.
* Times and "today" follow the computer's clock and timezone.
