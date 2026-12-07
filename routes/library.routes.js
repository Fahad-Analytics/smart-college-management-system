const router = require('express').Router();
const c = require('../controllers/libraryController');
const { authorize } = require('../middleware/auth');

router.get('/books', c.listBooks);
router.post('/books', authorize('admin'), c.saveBook);
router.put('/books/:id', authorize('admin'), c.saveBook);
router.delete('/books/:id', authorize('admin'), c.removeBook);
router.get('/issues', c.listIssues);
router.post('/issue', authorize('admin'), c.issue);
router.post('/return/:issueId', authorize('admin'), c.returnBook);
module.exports = router;
