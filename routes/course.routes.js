const router = require('express').Router();
const c = require('../controllers/courseController');
const { authorize } = require('../middleware/auth');

// courses
router.get('/', c.listCourses);
router.post('/', authorize('admin'), c.createCourse);
router.put('/:id', authorize('admin'), c.updateCourse);
router.delete('/:id', authorize('admin'), c.removeCourse);
module.exports = router;
