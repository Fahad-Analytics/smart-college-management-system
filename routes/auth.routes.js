const router = require('express').Router();
const c = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { required } = require('../middleware/validate');

router.post('/login', required(['email', 'password']), c.login);
router.post('/logout', c.logout);
router.get('/me', authenticate, c.me);
router.post('/change-password', authenticate, c.changePassword);
router.put('/profile', authenticate, c.updateProfile);
module.exports = router;
