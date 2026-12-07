const router = require('express').Router();
const c = require('../controllers/examController');
const { authorize } = require('../middleware/auth');

router.get('/', c.list);
router.get('/my-results', authorize('student'), c.myResults);
router.post('/', authorize('admin'), c.create);
router.put('/:id', authorize('admin'), c.update);
router.delete('/:id', authorize('admin'), c.remove);
router.get('/:id/subjects', authorize('admin', 'teacher'), c.subjects);
router.get('/:id/sheet', authorize('admin', 'teacher'), c.sheet);
router.post('/:id/marks', authorize('admin', 'teacher'), c.saveMarks);
router.post('/:id/publish', authorize('admin'), c.publish);
router.get('/:id/results', authorize('admin', 'teacher'), c.results);
router.get('/:id/result/:studentId', c.result);
module.exports = router;
