const orderService = require('../services/orderService');

async function placeOrder(req, res) {
  const order = await orderService.placeOrder(req.params.id, req.body ?? {}, req.user);
  res.status(201).json(order);
}

// Orders placed by the signed-in user.
async function listMyOrders(req, res) {
  const orders = await orderService.listOrders({ userId: req.user.id, status: req.query.status });
  res.json(orders);
}

// Every order for one event. Only the event's organiser may see these.
async function listEventOrders(req, res) {
  const orders = await orderService.listEventOrders(req.params.id, req.user);
  res.json(orders);
}

async function getOrder(req, res) {
  const order = await orderService.getOrderForUser(req.params.id, req.user);
  res.json(order);
}

async function cancelOrder(req, res) {
  const order = await orderService.cancelOrder(req.params.id, req.user);
  res.json(order);
}

module.exports = {
  placeOrder,
  listMyOrders,
  listEventOrders,
  getOrder,
  cancelOrder,
};
