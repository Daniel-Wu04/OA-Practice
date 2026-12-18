const { Router } = require('express');

const loansController = require('../controllers/loansController');

const router = Router();

router.get('/', loansController.listLoans);
router.post('/', loansController.borrowBook);
router.get('/:id', loansController.getLoan);
router.post('/:id/return', loansController.returnLoan);

module.exports = router;
