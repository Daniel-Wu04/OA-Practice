const eventService = require('../services/eventService');

// Controllers translate HTTP requests into service calls. Errors thrown here
// (or in the services) reach the error handler automatically in Express 5.

async function listEvents(req, res) {
  const events = await eventService.listEvents({ city: req.query.city });
  res.json(events);
}

async function getEvent(req, res) {
  const event = await eventService.getEventDetails(req.params.id);
  res.json(event);
}

async function createEvent(req, res) {
  const event = await eventService.createEvent(req.body ?? {}, req.user);
  res.status(201).json(event);
}

async function updateEvent(req, res) {
  const event = await eventService.updateEvent(req.params.id, req.body ?? {}, req.user);
  res.json(event);
}

module.exports = { listEvents, getEvent, createEvent, updateEvent };
