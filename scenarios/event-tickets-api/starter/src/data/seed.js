// Sample data loaded into the in-memory repositories at startup and by reset().
// Dates are relative to the current time so the sample events stay upcoming.
const DAY_MS = 24 * 60 * 60 * 1000;

function daysFromNow(days) {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function buildSeedData() {
  const users = [
    { id: 1, name: 'Priya Shah', email: 'priya@northstar-events.example', role: 'organiser' },
    { id: 2, name: 'Marcus Lee', email: 'marcus@lumen-live.example', role: 'organiser' },
    { id: 3, name: 'Ana Costa', email: 'ana.costa@example.com', role: 'attendee' },
    { id: 4, name: 'Tom Becker', email: 'tom.becker@example.com', role: 'attendee' },
  ];

  const events = [
    {
      id: 1,
      organiserId: 1,
      title: 'Jazz in the Park',
      description: 'An open-air evening of live jazz with three bands.',
      venue: "Regent's Park Bandstand",
      city: 'London',
      startsAt: daysFromNow(30),
      salesStart: daysFromNow(-10),
      salesEnd: daysFromNow(29),
      capacity: 200,
      priceCents: 2500,
    },
    {
      id: 2,
      organiserId: 1,
      title: 'Indie Night',
      description: 'Four local bands, one stage, late finish.',
      venue: 'Band on the Wall',
      city: 'Manchester',
      startsAt: daysFromNow(12),
      salesStart: daysFromNow(-20),
      salesEnd: daysFromNow(12),
      capacity: 120,
      priceCents: 1800,
    },
    {
      id: 3,
      organiserId: 2,
      title: 'Node.js Meetup: Scaling APIs',
      description: 'Talks on caching, queues and observability. Pizza included.',
      venue: 'Barbican Centre',
      city: 'London',
      startsAt: daysFromNow(7),
      salesStart: daysFromNow(-14),
      salesEnd: daysFromNow(6),
      capacity: 150,
      priceCents: 0,
    },
    {
      id: 4,
      organiserId: 2,
      title: 'Wheel-Throwing Pottery Workshop',
      description: 'A hands-on beginners class. All materials provided.',
      venue: 'Clayworks Studio',
      city: 'Bristol',
      startsAt: daysFromNow(21),
      salesStart: daysFromNow(-5),
      salesEnd: daysFromNow(20),
      capacity: 8,
      priceCents: 4500,
    },
    {
      id: 5,
      organiserId: 2,
      title: 'Paris Food Market',
      description: 'Street food, natural wine and a cookery stage.',
      venue: 'Le Carreau du Temple',
      city: 'Paris',
      startsAt: daysFromNow(45),
      salesStart: daysFromNow(-30),
      salesEnd: daysFromNow(44),
      capacity: 500,
      priceCents: 1200,
    },
    {
      id: 6,
      organiserId: 1,
      title: 'New Year Gala',
      description: 'Black-tie dinner and dance.',
      venue: 'The Roundhouse',
      city: 'London',
      startsAt: daysFromNow(-20),
      salesStart: daysFromNow(-60),
      salesEnd: daysFromNow(-21),
      capacity: 300,
      priceCents: 6000,
    },
  ];

  const orders = [
    {
      id: 1,
      eventId: 2,
      userId: 4,
      quantity: 2,
      unitPriceCents: 1800,
      subtotalCents: 3600,
      feeCents: 360,
      totalCents: 3960,
      currency: 'GBP',
      status: 'confirmed',
      createdAt: daysFromNow(-3),
      updatedAt: daysFromNow(-3),
    },
    {
      id: 2,
      eventId: 6,
      userId: 4,
      quantity: 1,
      unitPriceCents: 6000,
      subtotalCents: 6000,
      feeCents: 600,
      totalCents: 6600,
      currency: 'GBP',
      status: 'confirmed',
      createdAt: daysFromNow(-40),
      updatedAt: daysFromNow(-40),
    },
  ];

  const createdAt = daysFromNow(-90);
  return {
    users,
    events: events.map((event) => ({ ...event, createdAt, updatedAt: createdAt })),
    orders,
  };
}

module.exports = { buildSeedData };
