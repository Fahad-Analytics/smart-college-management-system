/**
 * routes/index.js
 * Mounts every module's router under /api. Everything except /api/auth needs a valid login.
 */
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');

router.use('/auth', require('./auth.routes'));
router.get('/public/stats', require('../controllers/publicController').stats); // landing page numbers

router.use(authenticate); // all routes below require login
router.use('/dashboard', require('./dashboard.routes'));
router.use('/students', require('./student.routes'));
router.use('/teachers', require('./teacher.routes'));
router.use('/courses', require('./course.routes'));
router.use('/subjects', require('./subject.routes'));
router.use('/attendance', require('./attendance.routes'));
router.use('/fees', require('./fee.routes'));
router.use('/exams', require('./exam.routes'));
router.use('/notices', require('./notice.routes'));
router.use('/timetable', require('./timetable.routes'));
router.use('/library', require('./library.routes'));
router.use('/leaves', require('./leave.routes'));
router.use('/reports', require('./report.routes'));

module.exports = router;
