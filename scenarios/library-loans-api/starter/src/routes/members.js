const { Router } = require('express');

const membersController = require('../controllers/membersController');
const { requireRole } = require('../middleware/auth');

const router = Router();

router.get('/', requireRole('librarian'), membersController.listMembers);
router.get('/:id', requireRole('librarian'), membersController.getMember);
router.get('/me', membersController.getCurrentMember);

module.exports = router;
