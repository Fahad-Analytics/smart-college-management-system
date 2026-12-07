const router = require('express').Router();
const c = require('../controllers/noticeController');
const { authorize } = require('../middleware/auth');

router.get('/', c.list);
router.post('/', authorize('admin', 'teacher'), c.create);
router.put('/:id', authorize('admin', 'teacher'), c.update);
router.delete('/:id', authorize('admin', 'teacher'), c.remove);
module.exports = router;
