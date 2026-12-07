const router = require('express').Router();
const c = require('../controllers/attendanceController');
const { authorize } = require('../middleware/auth');

router.get('/my', authorize('student'), c.my);
router.get('/sheet', authorize('admin', 'teacher'), c.sheet);
router.post('/', authorize('admin', 'teacher'), c.mark);
router.get('/summary', authorize('admin', 'teacher'), c.summary);
router.get('/low', authorize('admin', 'teacher'), c.low);
router.get('/daily', authorize('admin'), c.daily);
router.get('/student/:id', authorize('admin', 'teacher'), c.forStudent);
module.exports = router;
