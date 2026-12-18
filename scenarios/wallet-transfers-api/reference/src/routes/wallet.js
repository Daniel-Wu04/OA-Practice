const express = require('express');
const walletController = require('../controllers/walletController');
const transactionsController = require('../controllers/transactionsController');
const { authenticate, requireActiveAccount } = require('../middleware/auth');

const router = express.Router();

// Every wallet route acts on the signed-in user's own wallet.
router.use(authenticate);

router.get('/', walletController.getWallet);

// Moving money needs an account in good standing.
router.post('/deposits', requireActiveAccount, walletController.deposit);

router.get('/transactions', transactionsController.listTransactions);
router.get('/transactions/:id', transactionsController.getTransaction);

module.exports = router;
