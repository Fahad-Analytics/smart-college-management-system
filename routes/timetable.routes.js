const router = require('express').Router();
const c = require('../controllers/timetableController');
const { authorize } = require('../middleware/auth');

router.get('/', c.get);
router.post('/', authorize('admin'), c.save);
router.delete('/:id', authorize('admin'), c.remove);
module.exports = router;
