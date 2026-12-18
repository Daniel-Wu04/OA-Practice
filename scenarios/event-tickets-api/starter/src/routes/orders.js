const express = require('express');
const ordersController = require('../controllers/ordersController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Every order route acts on the signed-in user's own orders.
router.use(authenticate);

router.get('/', ordersController.listMyOrders);
router.get('/:id', ordersController.getOrder);
router.post('/:orderId/cancel', ordersController.cancelOrder);

module.exports = router;
