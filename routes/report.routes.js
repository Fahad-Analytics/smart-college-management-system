const router = require('express').Router();
const c = require('../controllers/reportController');
const { authorize } = require('../middleware/auth');

router.get('/', authorize('admin'), c.list);
router.get('/:type.csv', authorize('admin'), c.download);
module.exports = router;
