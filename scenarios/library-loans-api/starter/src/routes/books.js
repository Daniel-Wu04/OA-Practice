const { Router } = require('express');

const booksController = require('../controllers/booksController');
const { requireRole } = require('../middleware/auth');

const router = Router();

router.get('/', booksController.listBooks);
router.post('/', requireRole('librarian'), booksController.createBook);
router.get('/:id', booksController.getBook);

module.exports = router;
