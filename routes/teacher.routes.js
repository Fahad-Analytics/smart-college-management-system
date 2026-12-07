const router = require('express').Router();
const c = require('../controllers/teacherController');
const { authorize } = require('../middleware/auth');

router.get('/', authorize('admin'), c.list);
router.get('/:id', authorize('admin'), c.get);
router.post('/', authorize('admin'), c.create);
router.put('/:id', authorize('admin'), c.update);
router.delete('/:id', authorize('admin'), c.remove);
module.exports = router;
