const router = require('express').Router();
const c = require('../controllers/leaveController');
const { authorize } = require('../middleware/auth');

router.post('/', authorize('student', 'teacher'), c.apply);
router.get('/mine', c.mine);
router.get('/review', authorize('admin', 'teacher'), c.toReview);
router.put('/:id/review', authorize('admin', 'teacher'), c.review);
router.delete('/:id', c.cancel);
module.exports = router;
