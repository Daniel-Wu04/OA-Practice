const config = require('../config');
const orderRepository = require('../repositories/orderRepository');
const eventService = require('./eventService');
const { calculateOrderPrice } = require('./pricing');
const { ConflictError, NotFoundError } = require('../utils/errors');
const { parseId, validateOrderStatus, validateQuantity } = require('../utils/validation');

function assertSalesOpen(event, now) {
  if (now < Date.parse(event.salesStart)) {
    throw new ConflictError('Ticket sales for this event have not started');
  }
  if (now > Date.parse(event.salesEnd)) {
    throw new ConflictError('Ticket sales for this event have closed');
  }
}

async function placeOrder(eventId, input, user) {
  const event = await eventService.getEvent(eventId);
  const { quantity } = input;
  validateQuantity(quantity, config.maxTicketsPerOrder);
  assertSalesOpen(event, Date.now());

  const ticketsSold = await orderRepository.countTickets(event.id);
  const ticketsLeft = event.capacity - ticketsSold;
  if (quantity >= ticketsLeft) {
    throw new ConflictError(`Not enough tickets left (${ticketsLeft} remaining)`);
  }

  const price = calculateOrderPrice(event.priceCents, quantity);
  return orderRepository.create({
    eventId: event.id,
    userId: user.id,
    quantity,
    unitPriceCents: event.priceCents,
    ...price,
    currency: config.currency,
    status: 'confirmed',
  });
}

// Another user's order is reported as missing rather than forbidden,
// so order ids cannot be probed.
async function getOrderForUser(orderId, user) {
  const id = parseId(orderId);
  const order = id ? await orderRepository.findById(id) : null;
  if (!order || order.userId !== user.id) {
    throw new NotFoundError('Order not found');
  }
  return order;
}

// Newest orders first. Every filter is optional.
async function listOrders({ userId, eventId, status } = {}) {
  validateOrderStatus(status);
  const orders = await orderRepository.findAll({ userId, eventId, status });
  return orders.sort((a, b) => b.id - a.id);
}

async function listEventOrders(eventId, user) {
  const event = await eventService.getOwnEvent(eventId, user);
  return listOrders({ eventId: event.id });
}

async function cancelOrder(orderId, user) {
  const order = await getOrderForUser(orderId, user);
  if (order.status === 'cancelled') {
    throw new ConflictError('Order is already cancelled');
  }

  const event = await eventService.getEvent(order.eventId);
  if (Date.now() >= Date.parse(event.startsAt)) {
    throw new ConflictError('Orders cannot be cancelled once the event has started');
  }

  // Booking fees are not refundable.
  return orderRepository.update(order.id, {
    status: 'cancelled',
    refundCents: order.subtotalCents,
    cancelledAt: new Date().toISOString(),
  });
}

module.exports = {
  placeOrder,
  getOrderForUser,
  listOrders,
  listEventOrders,
  cancelOrder,
};
