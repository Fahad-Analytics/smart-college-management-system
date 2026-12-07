const router = require('express').Router();
const c = require('../controllers/courseController');
const { authorize } = require('../middleware/auth');

router.get('/', c.listSubjects);
router.post('/', authorize('admin'), c.createSubject);
router.put('/:id', authorize('admin'), c.updateSubject);
router.delete('/:id', authorize('admin'), c.removeSubject);
module.exports = router;
