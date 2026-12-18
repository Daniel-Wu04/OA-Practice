const express = require('express');
const transfersController = require('../controllers/transfersController');
const { authenticate, requireActiveAccount } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/', transfersController.listTransfers);
router.get('/:id', transfersController.getTransfer);

// Moving money needs an account in good standing.
router.post('/', requireActiveAccount, transfersController.createTransfer);

module.exports = router;
