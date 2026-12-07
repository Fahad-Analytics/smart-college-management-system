/**
 * db/seed.js
 * -----------------------------------------------------------
 * Fills the database with realistic demo data so the project
 * can be demonstrated immediately after `npm install`.
 *
 *   node db/seed.js          -> seeds only if the database is empty
 *   node db/seed.js --reset  -> deletes everything and seeds again
 *
 * Dates are generated relative to "today", so attendance, fee
 * payments and library due dates always look recent in a demo.
 */
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { ymd, addDays, receiptNo } = require('../utils/helpers');

const RESET = process.argv.includes('--reset');

function run() {
  const dbPath = require('path').join(__dirname, '..', 'data', 'college.db');
  if (RESET) {
    for (const f of [dbPath, dbPath + '-wal', dbPath + '-shm']) if (fs.existsSync(f)) fs.unlinkSync(f);
    delete require.cache[require.resolve('./index')];
  }
  const db = require('./index');

  const already = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (already > 0) {
    console.log('Database already has data - skipping seed (use --reset to rebuild).');
    return db;
  }

  // ---------- deterministic random generator (same data on every run) ----------
  let seed = 20261208;
  const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const between = (lo, hi) => Math.floor(lo + rand() * (hi - lo + 1));
  const hash = (pw) => bcrypt.hashSync(pw, 10);

  const today = ymd();
  const insertUser = db.prepare('INSERT INTO users (name, email, password_hash, role, phone) VALUES (?,?,?,?,?)');

  const tx = db.transaction(() => {
    // ===================== 1. Admin =====================
    const adminId = insertUser.run('Rajesh Kumar Saini', 'admin@college.edu', hash('Admin@123'), 'admin', '9810012345').lastInsertRowid;
    insertUser.run('Meenakshi Arora', 'office@college.edu', hash('Admin@123'), 'admin', '9810054321');

    // ===================== 2. Courses =====================
    const insCourse = db.prepare('INSERT INTO courses (code, name, department, duration_years, total_semesters, intake) VALUES (?,?,?,?,?,?)');
    const C = {};
    C.BCA = insCourse.run('BCA', 'Bachelor of Computer Applications', 'CS & IT', 3, 6, 120).lastInsertRowid;
    C.BBA = insCourse.run('BBA', 'Bachelor of Business Administration', 'Management', 3, 6, 60).lastInsertRowid;
    C.BCOM = insCourse.run('BCOM', 'Bachelor of Commerce (Hons.)', 'Commerce', 3, 6, 60).lastInsertRowid;
    C.MCA = insCourse.run('MCA', 'Master of Computer Applications', 'CS & IT', 2, 4, 60).lastInsertRowid;

    // ===================== 3. Teachers =====================
    const teacherData = [
      ['Dr. Neha Sharma', 'teacher@college.edu', 'CS & IT', 'Associate Professor', 'Ph.D. (Computer Science)', '2015-07-15'],
      ['Mr. Rohit Verma', 'rohit.verma@college.edu', 'CS & IT', 'Assistant Professor', 'M.Tech (CSE)', '2018-08-01'],
      ['Ms. Priya Nair', 'priya.nair@college.edu', 'CS & IT', 'Assistant Professor', 'MCA, UGC-NET', '2019-07-20'],
      ['Mr. Imran Qureshi', 'imran.qureshi@college.edu', 'CS & IT', 'Assistant Professor', 'M.Tech (IT)', '2017-01-10'],
      ['Dr. Anjali Mehta', 'anjali.mehta@college.edu', 'CS & IT', 'Professor', 'Ph.D. (Mathematics)', '2011-06-25'],
      ['Mr. Vikas Tyagi', 'vikas.tyagi@college.edu', 'CS & IT', 'Assistant Professor', 'M.Sc. (Electronics)', '2020-02-03'],
      ['Ms. Sana Khan', 'sana.khan@college.edu', 'CS & IT', 'Assistant Professor', 'MCA', '2021-08-16'],
      ['Mr. Arjun Rathore', 'arjun.rathore@college.edu', 'Management', 'Assistant Professor', 'MBA (Marketing)', '2016-07-11'],
      ['Ms. Pooja Bansal', 'pooja.bansal@college.edu', 'Management', 'Assistant Professor', 'MBA (HR), UGC-NET', '2019-01-07'],
      ['Dr. Kavita Joshi', 'kavita.joshi@college.edu', 'Commerce', 'Associate Professor', 'Ph.D. (Commerce)', '2013-07-01'],
      ['Mr. Deepak Chauhan', 'deepak.chauhan@college.edu', 'Commerce', 'Assistant Professor', 'M.Com, CA Inter', '2020-07-27'],
      ['Mr. Saurabh Mishra', 'saurabh.mishra@college.edu', 'CS & IT', 'Assistant Professor', 'M.Tech (Data Science)', '2022-01-17'],
    ];
    const insTeacher = db.prepare('INSERT INTO teachers (user_id, employee_id, department, designation, qualification, joining_date, salary) VALUES (?,?,?,?,?,?,?)');
    const T = teacherData.map((t, i) => {
      const uid = insertUser.run(t[0], t[1], hash('Teacher@123'), 'teacher', '98' + String(between(10000000, 99999999))).lastInsertRowid;
      const sal = t[3] === 'Professor' ? 145000 : t[3] === 'Associate Professor' ? 112000 : between(52, 78) * 1000;
      return insTeacher.run(uid, `EMP${String(101 + i)}`, t[2], t[3], t[4], t[5], sal).lastInsertRowid;
    });

    // ===================== 4. Subjects =====================
    const insSub = db.prepare('INSERT INTO subjects (code, name, course_id, semester, credits, type, teacher_id) VALUES (?,?,?,?,?,?,?)');
    const subjectsSpec = {
      BCA: {
        1: [['BCA101', 'Fundamentals of Computers & IT', 4, 0], ['BCA102', 'Programming in C', 4, 1], ['BCA103', 'Mathematics - I', 4, 4], ['BCA104', 'Business Communication', 3, 8], ['BCA105', 'C Programming Lab', 2, 1, 'Practical']],
        2: [['BCA201', 'Data Structures using C', 4, 2], ['BCA202', 'Digital Electronics', 4, 5], ['BCA203', 'Mathematics - II', 4, 4], ['BCA204', 'Environmental Studies', 3, 6], ['BCA205', 'Data Structures Lab', 2, 2, 'Practical']],
        3: [['BCA301', 'Object Oriented Programming using C++', 4, 3], ['BCA302', 'Database Management System', 4, 0], ['BCA303', 'Operating Systems', 4, 2], ['BCA304', 'Computer Organisation & Architecture', 4, 5], ['BCA305', 'DBMS Lab (SQL)', 2, 6, 'Practical']],
        4: [['BCA401', 'Java Programming', 4, 3], ['BCA402', 'Software Engineering', 4, 0], ['BCA403', 'Computer Networks', 4, 11], ['BCA404', 'Web Technologies', 4, 6], ['BCA405', 'Java Programming Lab', 2, 3, 'Practical']],
        5: [['BCA501', 'Python Programming', 4, 11], ['BCA502', 'Cloud Computing', 4, 2], ['BCA503', 'Information Security', 4, 0], ['BCA504', 'Computer Graphics', 4, 5], ['BCA505', 'Minor Project', 3, 1, 'Practical'], ['BCA506', 'Python Programming Lab', 2, 11, 'Practical']],
        6: [['BCA601', 'Mobile Application Development', 4, 6], ['BCA602', 'E-Commerce', 4, 7], ['BCA603', 'Data Analytics', 4, 11], ['BCA604', 'Major Project', 6, 0, 'Practical']],
      },
      BBA: {
        1: [['BBA101', 'Principles of Management', 4, 7], ['BBA102', 'Business Economics', 4, 9], ['BBA103', 'Financial Accounting', 4, 10], ['BBA104', 'Business Mathematics', 4, 4]],
        2: [['BBA201', 'Organisational Behaviour', 4, 8], ['BBA202', 'Business Statistics', 4, 4], ['BBA203', 'Cost Accounting', 4, 10], ['BBA204', 'Business Law', 4, 9]],
        3: [['BBA301', 'Marketing Management', 4, 7], ['BBA302', 'Human Resource Management', 4, 8], ['BBA303', 'Financial Management', 4, 9], ['BBA304', 'Management Information System', 4, 6]],
      },
      BCOM: {
        1: [['BCM101', 'Financial Accounting - I', 4, 9], ['BCM102', 'Business Organisation', 4, 7], ['BCM103', 'Micro Economics', 4, 10], ['BCM104', 'Business Mathematics & Statistics', 4, 4]],
        5: [['BCM501', 'Income Tax Law & Practice', 4, 9], ['BCM502', 'Auditing', 4, 10], ['BCM503', 'Corporate Accounting', 4, 10], ['BCM504', 'GST & Indirect Taxes', 4, 9]],
      },
      MCA: {
        1: [['MCA101', 'Advanced Data Structures', 4, 2], ['MCA102', 'Advanced Database Systems', 4, 0], ['MCA103', 'Discrete Mathematics', 4, 4], ['MCA104', 'Computer Networks & Protocols', 4, 3]],
        3: [['MCA301', 'Machine Learning', 4, 11], ['MCA302', 'Cloud Computing & DevOps', 4, 2], ['MCA303', 'Mobile Computing', 4, 6], ['MCA304', 'Full Stack Web Development', 4, 3]],
      },
    };
    const S = {}; // S[course][sem] = [{id, credits}]
    for (const [course, sems] of Object.entries(subjectsSpec)) {
      S[course] = {};
      for (const [sem, list] of Object.entries(sems)) {
        S[course][sem] = list.map(([code, name, credits, tIdx, type]) => ({
          id: insSub.run(code, name, C[course], Number(sem), credits, type || 'Theory', T[tIdx]).lastInsertRowid,
          credits,
        }));
      }
    }

    // ===================== 5. Students =====================
    const male = ['Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Rohan', 'Kunal', 'Mohit', 'Harsh', 'Yash', 'Ankit', 'Rahul', 'Sahil', 'Faizan', 'Ayaan', 'Ishaan', 'Kartik', 'Nikhil', 'Shivam', 'Tushar', 'Varun', 'Zaid', 'Abhishek', 'Gaurav', 'Manish', 'Pranav', 'Rehan', 'Deepanshu', 'Lakshay', 'Anuj', 'Sarthak'];
    const female = ['Ananya', 'Diya', 'Ishita', 'Kavya', 'Priya', 'Sneha', 'Riya', 'Aditi', 'Muskan', 'Nidhi', 'Pooja', 'Sakshi', 'Tanvi', 'Shreya', 'Khushi', 'Mehak', 'Ayesha', 'Simran', 'Neha', 'Bhavya', 'Zoya', 'Payal', 'Kritika', 'Anjali', 'Radhika'];
    const surnames = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Chauhan', 'Agarwal', 'Tyagi', 'Saini', 'Khan', 'Ansari', 'Rana', 'Jain', 'Goel', 'Mittal', 'Yadav', 'Rawat', 'Bansal', 'Malik', 'Siddiqui', 'Pundir', 'Kashyap', 'Garg', 'Rastogi', 'Negi', 'Bhatia'];
    const fathers = ['Ramesh', 'Suresh', 'Mahesh', 'Rakesh', 'Anil', 'Sunil', 'Vinod', 'Sanjay', 'Ajay', 'Pramod', 'Naresh', 'Mukesh', 'Iqbal', 'Salim', 'Rajendra', 'Satish', 'Ashok', 'Dinesh'];
    const cities = ['Saharanpur', 'Noida', 'Ghaziabad', 'Meerut', 'Muzaffarnagar', 'Greater Noida', 'Dehradun', 'Roorkee', 'Delhi', 'Bulandshahr', 'Hapur', 'Bijnor'];
    const localities = ['Sector 62', 'Raj Nagar Extension', 'Indirapuram', 'Court Road', 'Civil Lines', 'Shastri Nagar', 'Sector 15', 'Gandhi Colony', 'Model Town', 'Vasundhara', 'Kamla Nagar', 'Patel Nagar'];
    const cohorts = [
      ['BCA', 1, 18], ['BCA', 3, 18], ['BCA', 5, 20],
      ['BBA', 1, 12], ['BBA', 3, 12],
      ['BCOM', 1, 12], ['BCOM', 5, 10],
      ['MCA', 1, 12], ['MCA', 3, 10],
    ];
    const insStudent = db.prepare(`INSERT INTO students (user_id, enrollment_no, roll_no, course_id, semester, section, gender, dob, guardian_name, guardian_phone, address, city, admission_year)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const usedEmails = new Set();
    const students = []; // {id, course, sem, regularity}
    const thisYear = new Date().getFullYear();
        for (const [course, sem, count] of cohorts) {
      const admYear = thisYear - Math.floor((sem - 1) / 2);
      for (let i = 1; i <= count; i++) {
        let name, gender, email;
        const first = course === 'BCA' && sem === 5 && i === 1; // the demo student account
        if (first) { name = 'Aarav Gupta'; gender = 'Male'; email = 'student@college.edu'; }
        else {
          gender = rand() < 0.52 ? 'Male' : 'Female';
          const fn = gender === 'Male' ? pick(male) : pick(female);
          name = `${fn} ${pick(surnames)}`;
          let base = name.toLowerCase().replace(/\s+/g, '.');
          email = `${base}@student.college.edu`;
          let n = 2;
          while (usedEmails.has(email)) email = `${base}${n++}@student.college.edu`;
        }
        usedEmails.add(email);
        const uid = insertUser.run(name, email, hash('Student@123'), 'student', '9' + String(between(100000000, 999999999))).lastInsertRowid;
        const yy = String(admYear).slice(2);
        const enroll = `GU${yy}${course}${String(i).padStart(3, '0')}`;
        const dobYear = admYear - (course === 'MCA' ? 21 : 18) - between(0, 1);
        const dob = `${dobYear}-${String(between(1, 12)).padStart(2, '0')}-${String(between(1, 28)).padStart(2, '0')}`;
        const surname = name.split(' ').slice(-1)[0];
        const city = pick(cities);
        const sid = insStudent.run(uid, enroll, `${course}-${sem}${String(i).padStart(2, '0')}`, C[course], sem, i % 2 ? 'A' : 'B', gender, dob,
          `${pick(fathers)} ${surname}`, '9' + String(between(100000000, 999999999)), `H.No. ${between(10, 999)}, ${pick(localities)}`, city, admYear).lastInsertRowid;
        // "regularity" decides how often the student attends -> some fall below 75%
        let regularity = first ? 0.9 : rand() < 0.18 ? 0.55 + rand() * 0.17 : 0.76 + rand() * 0.22;
        students.push({ id: sid, course, sem, regularity, idx: i });
      }
    }

    // ===================== 6. Timetable =====================
    const periods = [['09:30', '10:20'], ['10:20', '11:10'], ['11:20', '12:10'], ['12:10', '13:00'], ['13:40', '14:30'], ['14:30', '15:20']];
    const rooms = { BCA: ['LT-101', 'LT-102', 'LT-103'], BBA: ['MB-201', 'MB-202'], BCOM: ['CB-301', 'CB-302'], MCA: ['LT-104', 'LT-105'] };
    const insTT = db.prepare('INSERT INTO timetable (course_id, semester, day, period, start_time, end_time, subject_id, room) VALUES (?,?,?,?,?,?,?,?)');
    const TT = {}; // TT[course-sem][day] = [subjectIds]
    const activeGroups = [...new Set(cohorts.map(([c, s]) => `${c}-${s}`))];
    const teacherOf = {};
    for (const r of db.prepare('SELECT id, teacher_id, type FROM subjects').all()) teacherOf[r.id] = r;
    const busy = new Set(); // "teacherId-day-period" -> a teacher can't be in two rooms at once
    activeGroups.forEach((key, gi) => {
      const [course, sem] = key.split('-');
      const subs = S[course][sem];
      TT[key] = {};
      for (let day = 1; day <= 6; day++) {
        const nPeriods = day === 6 ? 3 : 5;
        TT[key][day] = [];
        for (let p = 1; p <= nPeriods; p++) {
          // pick the subject with the fewest lectures so far this week whose teacher is free in this period
          const free = subs.filter((c) => !busy.has(`${teacherOf[c.id].teacher_id}-${day}-${p}`) && TT[key][day].filter((x) => x === c.id).length < 2);
          const count = (c) => Object.values(TT[key]).flat().filter((x) => x === c.id).length;
          free.sort((a, b) => count(a) - count(b) || ((a.id + day + p + gi) % 3) - ((b.id + day + p + gi) % 3));
          const chosen = free[0] || null;
          if (!chosen) continue; // free period
          busy.add(`${teacherOf[chosen.id].teacher_id}-${day}-${p}`);
          const isLab = teacherOf[chosen.id].type === 'Practical';
          const room = isLab ? `Lab-${(gi % 3) + 1}` : rooms[course][gi % rooms[course].length];
          insTT.run(C[course], Number(sem), day, p, periods[p - 1][0], periods[p - 1][1], chosen.id, room);
          TT[key][day].push(chosen.id);
        }
      }
    });

    // ===================== 7. Attendance (last ~9 weeks up to yesterday) =====================
    const insAtt = db.prepare('INSERT OR IGNORE INTO attendance (subject_id, student_id, date, status, marked_by) VALUES (?,?,?,?,?)');
    const teacherUserOfSubject = {};
    for (const r of db.prepare('SELECT s.id, t.user_id FROM subjects s LEFT JOIN teachers t ON t.id = s.teacher_id').all()) teacherUserOfSubject[r.id] = r.user_id;
    const holidays = new Set();
    for (let d = 63; d >= 1; d--) {
      const date = addDays(today, -d);
      const dow = new Date(date + 'T00:00:00').getDay(); // 0 Sunday
      if (dow === 0 || holidays.has(date)) continue;
      if (rand() < 0.04) continue; // occasional holiday / event day
      for (const st of students) {
        const subs = new Set(TT[`${st.course}-${st.sem}`][dow] || []);
        for (const subId of subs) {
          const r = rand();
          const status = r < st.regularity ? 'P' : r < st.regularity + 0.04 ? 'L' : 'A';
          insAtt.run(subId, st.id, date, status, teacherUserOfSubject[subId]);
        }
      }
    }

    // ===================== 8. Fee structures + payments =====================
    const feeTable = { BCA: [32000, 2500, 1500, 3000], BBA: [30000, 2500, 1500, 2500], BCOM: [24000, 2000, 1000, 2000], MCA: [45000, 3000, 2000, 4000] };
    const insFee = db.prepare('INSERT INTO fee_structures (course_id, semester, tuition_fee, exam_fee, library_fee, other_fee, due_date) VALUES (?,?,?,?,?,?,?)');
    const FS = {};
    for (const [course, max] of [['BCA', 6], ['BBA', 6], ['BCOM', 6], ['MCA', 4]]) {
      for (let sem = 1; sem <= max; sem++) {
        const f = feeTable[course];
        const due = sem % 2 ? `${thisYear}-08-31` : `${thisYear}-02-28`;
        FS[`${course}-${sem}`] = { id: insFee.run(C[course], sem, f[0] + (sem > 2 ? 1000 : 0), f[1], f[2], f[3], due).lastInsertRowid, total: f[0] + (sem > 2 ? 1000 : 0) + f[1] + f[2] + f[3] };
      }
    }
    const insPay = db.prepare('INSERT INTO payments (receipt_no, student_id, fee_structure_id, amount, method, transaction_id, status, remarks, collected_by, paid_at) VALUES (?,?,?,?,?,?,?,?,?,?)');
    let payCount = 0;
    const methods = ['UPI', 'Debit Card', 'Net Banking', 'Cash', 'Credit Card', 'UPI', 'UPI'];
    const addPayment = (stId, fs, amount, daysAgo, method) => {
      payCount++;
      const paidAt = `${addDays(today, -daysAgo)} ${String(between(9, 17)).padStart(2, '0')}:${String(between(0, 59)).padStart(2, '0')}:00`;
      const online = method !== 'Cash';
      insPay.run(receiptNo(payCount), stId, fs.id, amount, method, online ? 'TXN' + between(100000000, 999999999) : null, 'Success',
        online ? 'Online payment' : 'Paid at accounts counter', online ? null : adminId, paidAt);
    };
    for (const st of students) {
      const fs = FS[`${st.course}-${st.sem}`];
      const r = rand();
      if (st.idx === 1 && st.course === 'BCA' && st.sem === 5) {
        addPayment(st.id, fs, 20000, 110, 'UPI'); // demo student keeps a balance to show the payment gateway
      } else if (r < 0.66) {
        addPayment(st.id, fs, fs.total, between(5, 120), pick(methods));
      } else if (r < 0.84) {
        addPayment(st.id, fs, Math.round(fs.total * 0.5 / 1000) * 1000, between(20, 120), pick(methods));
      } // else: nothing paid -> appears in due list
      // all previous semesters were fully paid by seniors
      for (let ps = 1; ps < st.sem; ps++) {
        const prev = FS[`${st.course}-${ps}`];
        addPayment(st.id, prev, prev.total, 190 + (st.sem - 1 - ps) * 180 + between(0, 60), pick(methods));
      }
    }

    // ===================== 9. Exams + marks =====================
    const insExam = db.prepare('INSERT INTO exams (name, course_id, semester, session, start_date, is_published) VALUES (?,?,?,?,?,?)');
    const insMark = db.prepare('INSERT INTO marks (exam_id, student_id, subject_id, internal_marks, external_marks, entered_by) VALUES (?,?,?,?,?,?)');
    const examPlan = [
      // [course, subjectSem, studentsCurrentlyInSem, name, session, published]
      ['BCA', 4, 5, 'End Semester Examination', `Even Sem ${thisYear}`, 1, `${thisYear}-05-12`],
      ['BCA', 2, 3, 'End Semester Examination', `Even Sem ${thisYear}`, 1, `${thisYear}-05-12`],
      ['BBA', 2, 3, 'End Semester Examination', `Even Sem ${thisYear}`, 1, `${thisYear}-05-14`],
      ['MCA', 2, 3, 'End Semester Examination', `Even Sem ${thisYear}`, 1, `${thisYear}-05-15`],
      ['BCA', 3, 5, 'End Semester Examination', `Odd Sem ${thisYear - 1}`, 1, `${thisYear - 1}-12-08`],
      ['BCA', 1, 3, 'End Semester Examination', `Odd Sem ${thisYear - 1}`, 1, `${thisYear - 1}-12-08`],
      ['BCA', 5, 5, 'Mid Semester Examination', `Odd Sem ${thisYear}`, 0, addDays(today, -21)],
      ['BCA', 3, 3, 'Mid Semester Examination', `Odd Sem ${thisYear}`, 0, addDays(today, -21)],
    ];
    // MCA sem 2 subjects are needed for the MCA result above
    S.MCA[2] = [['MCA201', 'Design & Analysis of Algorithms', 4, 2], ['MCA202', 'Software Project Management', 4, 0], ['MCA203', 'Web Technologies & Frameworks', 4, 3], ['MCA204', 'Operating System Internals', 4, 5]]
      .map(([code, name, credits, tIdx]) => ({ id: insSub.run(code, name, C.MCA, 2, credits, 'Theory', T[tIdx]).lastInsertRowid, credits }));
    for (const [course, subSem, curSem, name, session, published, start] of examPlan) {
      const examId = insExam.run(name, C[course], subSem, session, start, published).lastInsertRowid;
      const group = students.filter((s) => s.course === course && s.sem === curSem);
      const subs = S[course][subSem];
      group.forEach((st, gi) => {
        // mid-sem exam: marks entered only for the first 3 subjects to demo marks entry
        const subsToFill = published ? subs : subs.slice(0, 3);
        const ability = st.idx === 1 && course === 'BCA' ? 0.86 : 0.45 + rand() * 0.5;
        for (const sub of subsToFill) {
          const internal = Math.min(30, Math.max(8, Math.round(30 * (ability + (rand() - 0.5) * 0.2))));
          const external = Math.min(70, Math.max(14, Math.round(70 * (ability + (rand() - 0.5) * 0.28))));
          const tUser = teacherUserOfSubject[sub.id] || adminId;
          insMark.run(examId, st.id, sub.id, internal, external, tUser);
        }
      });
    }

    // ===================== 10. Notices =====================
    const insNotice = db.prepare('INSERT INTO notices (title, body, category, audience, is_pinned, created_by, created_at) VALUES (?,?,?,?,?,?,?)');
    const noticeData = [
      ['Odd Semester End-Term Examination Schedule', 'The end-term examinations for all odd semesters will commence from the third week of December. Date sheets are available with the examination cell. Students with attendance below 75% must meet their HOD before admit cards are issued.', 'Examination', 'all', 1, 2],
      ['Last Date for Semester Fee Submission', 'Students who have not yet cleared their semester fee are requested to pay online through the portal or at the accounts counter before the due date to avoid a late fine of ₹50 per day.', 'Fees', 'student', 1, 4],
      ['Workshop on Full Stack Web Development', 'The Department of CS & IT is organising a two-day hands-on workshop on Node.js, Express and React in Lab-2. BCA and MCA students may register with their class coordinator.', 'Event', 'student', 0, 6],
      ['Faculty Meeting - Result Analysis', 'All faculty members are requested to attend the result analysis meeting in the conference room at 3:00 PM on Friday. Please bring subject-wise mark summaries.', 'Meeting', 'teacher', 0, 3],
      ['Annual Sports Meet "Josh 2026"', 'Registrations are open for cricket, badminton, athletics and tug of war. Interested students can register with the sports committee in the main block before the deadline.', 'Sports', 'all', 0, 9],
      ['Library Timing Extended During Exams', 'The central library will remain open from 8:30 AM to 7:00 PM on all working days during the examination period. Students must carry their ID cards.', 'Library', 'all', 0, 12],
      ['Submission of Minor Project Reports', 'BCA 5th semester students must submit one spiral-bound minor project report per group along with the GitHub link of their project. Viva-voce dates will be shared by the project guide.', 'Academic', 'student', 0, 15],
      ['Holiday on account of Guru Nanak Jayanti', 'The college will remain closed on account of Guru Nanak Jayanti. Classes will resume as per the regular timetable on the next working day.', 'Holiday', 'all', 0, 24],
    ];
    for (const [title, body, cat, aud, pin, daysAgo] of noticeData) {
      insNotice.run(title, body, cat, aud, pin, adminId, `${addDays(today, -daysAgo)} 10:${String(between(10, 59))}:00`);
    }

    // ===================== 11. Library =====================
    const bookData = [
      ['9789387284494', 'Let Us C', 'Yashavant Kanetkar', 'BPB Publications', 'Programming', 6],
      ['9780070634060', 'Programming in ANSI C', 'E. Balagurusamy', 'McGraw Hill Education', 'Programming', 8],
      ['9788183330084', 'Data Structures Through C', 'Yashavant Kanetkar', 'BPB Publications', 'Programming', 5],
      ['9780073523323', 'Database System Concepts', 'Abraham Silberschatz, Henry F. Korth, S. Sudarshan', 'McGraw Hill', 'Database', 4],
      ['9788126554270', 'Operating System Concepts', 'Abraham Silberschatz, Peter B. Galvin', 'Wiley India', 'Operating Systems', 5],
      ['9789332518742', 'Computer Networks', 'Andrew S. Tanenbaum, David J. Wetherall', 'Pearson', 'Networking', 4],
      ['9788120340114', 'Fundamentals of Computers', 'V. Rajaraman', 'PHI Learning', 'Fundamentals', 7],
      ['9788176567527', 'Computer Fundamentals', 'Pradeep K. Sinha, Priti Sinha', 'BPB Publications', 'Fundamentals', 6],
      ['9789352135981', 'Java: The Complete Reference', 'Herbert Schildt', 'McGraw Hill', 'Programming', 5],
      ['9789386052902', 'Python Programming: Using Problem Solving Approach', 'Reema Thareja', 'Oxford University Press', 'Programming', 6],
      ['9780134685991', 'Effective Java', 'Joshua Bloch', 'Addison-Wesley', 'Programming', 2],
      ['9781593279509', 'Eloquent JavaScript', 'Marijn Haverbeke', 'No Starch Press', 'Web Development', 3],
      ['9781839214110', 'Node.js Design Patterns', 'Mario Casciaro, Luciano Mammino', 'Packt Publishing', 'Web Development', 2],
      ['9789339212094', 'Software Engineering: A Practitioner\'s Approach', 'Roger S. Pressman', 'McGraw Hill', 'Software Engineering', 4],
      ['9788177588293', 'Digital Logic and Computer Design', 'M. Morris Mano', 'Pearson', 'Electronics', 4],
      ['9788131711859', 'Computer System Architecture', 'M. Morris Mano', 'Pearson', 'Electronics', 3],
      ['9789353066611', 'Object Oriented Programming with C++', 'E. Balagurusamy', 'McGraw Hill', 'Programming', 6],
      ['9789332555761', 'Discrete Mathematics and Its Applications', 'Kenneth H. Rosen', 'McGraw Hill', 'Mathematics', 3],
      ['9789386650573', 'Business Communication', 'Meenakshi Raman, Prakash Singh', 'Oxford University Press', 'Management', 5],
      ['9789352605774', 'Principles and Practice of Management', 'L.M. Prasad', 'Sultan Chand & Sons', 'Management', 5],
      ['9789351343202', 'Marketing Management', 'Philip Kotler, Kevin Lane Keller', 'Pearson', 'Management', 4],
      ['9789387572911', 'Financial Accounting', 'T.S. Grewal', 'Sultan Chand & Sons', 'Commerce', 6],
      ['9789390176175', 'Students\' Guide to Income Tax', 'Vinod K. Singhania, Monica Singhania', 'Taxmann', 'Commerce', 4],
      ['9789352866373', 'Cloud Computing: Principles and Paradigms', 'Rajkumar Buyya', 'Wiley India', 'Cloud', 3],
      ['9788131760925', 'Cryptography and Network Security', 'William Stallings', 'Pearson', 'Security', 3],
      ['9789353163327', 'Computer Graphics', 'Donald Hearn, M. Pauline Baker', 'Pearson', 'Graphics', 3],
      ['9789332901575', 'Head First Java', 'Kathy Sierra, Bert Bates', 'O\'Reilly', 'Programming', 3],
      ['9789352137015', 'Data Mining: Concepts and Techniques', 'Jiawei Han, Micheline Kamber', 'Morgan Kaufmann', 'Data Science', 2],
      ['9788121939164', 'Quantitative Aptitude for Competitive Examinations', 'R.S. Aggarwal', 'S. Chand', 'Aptitude', 8],
      ['9780143440024', 'Wings of Fire', 'A.P.J. Abdul Kalam', 'Universities Press', 'Biography', 4],
    ];
    const insBook = db.prepare('INSERT INTO books (isbn, title, author, publisher, category, total_copies, available_copies, shelf) VALUES (?,?,?,?,?,?,?,?)');
    const bookIds = bookData.map((b, i) => ({ id: insBook.run(b[0], b[1], b[2], b[3], b[4], b[5], b[5], `R${(i % 6) + 1}-S${(i % 4) + 1}`).lastInsertRowid, copies: b[5] }));
    const outCount = {};
    const returnedOk = (b) => (outCount[b.id] || 0) < b.copies - 1;
    const insIssue = db.prepare('INSERT INTO book_issues (book_id, student_id, issue_date, due_date, return_date, fine) VALUES (?,?,?,?,?,?)');
    const decBook = db.prepare('UPDATE books SET available_copies = available_copies - 1 WHERE id = ?');
    for (let k = 0; k < 46; k++) {
      const st = k === 0 ? students[students.findIndex((s) => s.course === 'BCA' && s.sem === 5)] : pick(students);
      let book = k === 0 ? bookIds[9] : pick(bookIds);
      if (!returnedOk(book)) continue;
      const issued = addDays(today, -between(2, 40));
      const due = addDays(issued, 14);
      const returned = k > 0 && rand() < 0.55;
      if (returned) {
        const retDate = addDays(issued, between(5, 20));
        const late = Math.max(0, Math.round((new Date(retDate) - new Date(due)) / 86400000));
        insIssue.run(book.id, st.id, issued, due, retDate, late * 5);
      } else {
        insIssue.run(book.id, st.id, issued, due, null, 0);
        decBook.run(book.id);
        outCount[book.id] = (outCount[book.id] || 0) + 1;
      }
    }

    // ===================== 12. Leave requests =====================
    const insLeave = db.prepare('INSERT INTO leave_requests (user_id, leave_type, from_date, to_date, reason, status, reviewed_by, review_note, created_at) VALUES (?,?,?,?,?,?,?,?,?)');
    const demoIdx = students.findIndex((s) => s.course === 'BCA' && s.sem === 5 && s.idx === 1);
    const studentUser = (i) => db.prepare('SELECT user_id FROM students WHERE id=?').get(students[i].id).user_id;
    const teacherUser = (i) => db.prepare('SELECT user_id FROM teachers WHERE id=?').get(T[i]).user_id;
    const neha = teacherUser(0);
    const leaves = [
      [studentUser(demoIdx), 'Medical', addDays(today, 3), addDays(today, 4), 'Dental surgery appointment, doctor has advised rest for two days.', 'Pending', null, null, 1],
      [studentUser(41), 'Personal', addDays(today, -12), addDays(today, -10), 'Elder sister\'s wedding in Meerut.', 'Approved', neha, 'Approved. Cover the missed topics.', 15],
      [studentUser(44), 'Medical', addDays(today, -6), addDays(today, -5), 'Viral fever, medical certificate attached at the office.', 'Approved', neha, 'Get well soon.', 7],
      [studentUser(47), 'Personal', addDays(today, 5), addDays(today, 5), 'Attending passport verification at the regional office.', 'Pending', null, null, 0],
      [studentUser(20), 'Event', addDays(today, 8), addDays(today, 9), 'Selected for inter-college hackathon at Noida.', 'Pending', null, null, 0],
      [studentUser(25), 'Personal', addDays(today, -20), addDays(today, -19), 'Family function.', 'Rejected', neha, 'Internal test scheduled on these dates.', 22],
      [teacherUser(1), 'Casual', addDays(today, 6), addDays(today, 6), 'Personal work at bank.', 'Pending', null, null, 0],
      [teacherUser(4), 'Duty', addDays(today, -15), addDays(today, -14), 'Invited as external examiner at CCS University.', 'Approved', adminId, 'Approved as duty leave.', 18],
      [teacherUser(6), 'Medical', addDays(today, 2), addDays(today, 3), 'Follow-up medical check-up.', 'Pending', null, null, 1],
    ];
    for (const l of leaves) insLeave.run(l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], `${addDays(today, -l[8])} 11:20:00`);

    // ===================== 13. Activity log =====================
    const acts = ['Published notice: Odd Semester End-Term Examination Schedule', 'Recorded fee payment RCPT for Kavya Sharma (Cash)', 'Added new book: Node.js Design Patterns', 'Updated timetable for BCA Semester 5', 'Approved leave request of Dr. Anjali Mehta', 'Created exam: Mid Semester Examination (BCA Sem 5)'];
    acts.forEach((a, i) => db.prepare('INSERT INTO activity_log (user_id, action, created_at) VALUES (?,?,?)').run(adminId, a, `${addDays(today, -(i + 1))} 1${i}:15:00`));
  });

  tx();
  const counts = ['users', 'students', 'teachers', 'courses', 'subjects', 'attendance', 'payments', 'marks', 'books', 'book_issues', 'notices', 'timetable', 'leave_requests']
    .map((t) => `${t}=${db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c}`).join(', ');
  console.log('Seed complete:', counts);
  return db;
}

if (require.main === module) run();
module.exports = run;
