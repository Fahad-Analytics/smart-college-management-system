const router = require('express').Router();
const c = require('../controllers/dashboardController');
const { authorize } = require('../middleware/auth');

router.get('/admin', authorize('admin'), c.admin);
router.get('/teacher', authorize('teacher'), c.teacher);
router.get('/student', authorize('student'), c.student);
module.exports = router;
