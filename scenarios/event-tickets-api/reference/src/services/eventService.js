const eventRepository = require('../repositories/eventRepository');
const orderRepository = require('../repositories/orderRepository');
const { ConflictError, ForbiddenError, NotFoundError } = require('../utils/errors');
const { EVENT_FIELDS, parseId, pick, validateEvent } = require('../utils/validation');

const TEXT_FIELDS = ['title', 'description', 'venue', 'city'];

// Adds live ticket availability to an event record.
async function withAvailability(event) {
  const ticketsSold = await orderRepository.countTickets(event.id);
  return { ...event, ticketsSold, ticketsRemaining: event.capacity - ticketsSold };
}

function trimText(data) {
  const result = { ...data };
  for (const field of TEXT_FIELDS) {
    if (typeof result[field] === 'string') {
      result[field] = result[field].trim();
    }
  }
  return result;
}

// Upcoming events, soonest first, optionally limited to one city.
async function listEvents({ city } = {}) {
  const filter = { startsAfter: new Date().toISOString() };
  if (typeof city === 'string' && city.trim() !== '') {
    filter.city = city.trim();
  }

  const events = await eventRepository.findAll(filter);
  events.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return Promise.all(events.map(withAvailability));
}

// Loads an event by its route id, or throws a 404.
async function getEvent(eventId) {
  const id = parseId(eventId);
  const event = id ? await eventRepository.findById(id) : null;
  if (!event) {
    throw new NotFoundError('Event not found');
  }
  return event;
}

async function getEventDetails(eventId) {
  const event = await getEvent(eventId);
  return withAvailability(event);
}

// Loads an event and checks that the signed-in organiser owns it.
async function getOwnEvent(eventId, user) {
  const event = await getEvent(eventId);
  if (event.organiserId !== user.id) {
    throw new ForbiddenError('You can only manage your own events');
  }
  return event;
}

async function createEvent(input, user) {
  const data = trimText({
    // Unless the organiser sets a sales window, sales open now and close when the event starts.
    salesStart: new Date().toISOString(),
    salesEnd: input.startsAt,
    ...pick(input, EVENT_FIELDS),
  });
  validateEvent(data);

  const event = await eventRepository.create({ ...data, organiserId: user.id });
  return withAvailability(event);
}

async function updateEvent(eventId, input, user) {
  const event = await getOwnEvent(eventId, user);
  const changes = trimText(pick(input, EVENT_FIELDS));
  validateEvent({ ...event, ...changes });

  if (changes.capacity !== undefined) {
    const ticketsSold = await orderRepository.countTickets(event.id);
    if (changes.capacity < ticketsSold) {
      throw new ConflictError(`capacity cannot be lower than the ${ticketsSold} tickets already sold`);
    }
  }

  const updated = await eventRepository.update(event.id, changes);
  return withAvailability(updated);
}

module.exports = {
  listEvents,
  getEvent,
  getEventDetails,
  getOwnEvent,
  createEvent,
  updateEvent,
};
