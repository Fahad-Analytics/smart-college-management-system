const router = require('express').Router();
const c = require('../controllers/feeController');
const { authorize } = require('../middleware/auth');

router.get('/structures', c.listStructures);
router.post('/structures', authorize('admin'), c.saveStructure);
router.put('/structures/:id', authorize('admin'), c.saveStructure);
router.delete('/structures/:id', authorize('admin'), c.removeStructure);

router.get('/my', authorize('student'), c.my);
router.post('/checkout', authorize('student'), c.checkout);              // mock gateway step 1
router.post('/checkout/:orderId/confirm', authorize('student'), c.confirm); // mock gateway step 2

router.get('/student/:id', authorize('admin'), c.forStudent);
router.get('/payments', authorize('admin'), c.listPayments);
router.post('/payments', authorize('admin'), c.recordPayment);
router.get('/dues', authorize('admin'), c.dues);
router.get('/stats', authorize('admin'), c.stats);
module.exports = router;
