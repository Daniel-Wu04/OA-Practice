const express = require('express');
const usersController = require('../controllers/usersController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Only signed-in users can look other people up.
router.use(authenticate);

router.get('/', usersController.searchUsers);
router.get('/:id', usersController.getUser);

module.exports = router;
