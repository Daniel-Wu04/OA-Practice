const express = require('express');
const eventsController = require('../controllers/eventsController');
const ordersController = require('../controllers/ordersController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Browsing events is public.
router.get('/', eventsController.listEvents);
router.get('/:id', eventsController.getEvent);

// Managing events is for organisers.
router.post('/', authenticate, requireRole('organiser'), eventsController.createEvent);
router.patch('/:id', authenticate, requireRole('organiser'), eventsController.updateEvent);
router.get('/:id/orders', authenticate, requireRole('organiser'), ordersController.listEventOrders);

// Any signed-in user can buy tickets.
router.post('/:id/orders', authenticate, ordersController.placeOrder);

module.exports = router;
