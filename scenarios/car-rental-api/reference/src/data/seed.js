// Sample data loaded into the in-memory repositories at startup and by reset().
// Booking dates are relative to today, so the sample bookings never go stale.
const DAY_MS = 24 * 60 * 60 * 1000;

function dayFromToday(days) {
  return new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
}

function buildSeedData() {
  const users = [
    { id: 1, name: 'Maya Chen', email: 'maya.chen@example.com', role: 'owner' },
    { id: 2, name: 'Jordan Reyes', email: 'jordan.reyes@example.com', role: 'owner' },
    { id: 3, name: 'Sam Okafor', email: 'sam.okafor@example.com', role: 'owner' },
    { id: 4, name: 'Lena Fischer', email: 'lena.fischer@example.com', role: 'renter' },
    { id: 5, name: 'Chris Morgan', email: 'chris.morgan@example.com', role: 'renter' },
    { id: 6, name: 'Ava Thompson', email: 'ava.thompson@example.com', role: 'renter' },
  ];

  const cars = [
    { id: 1, ownerId: 1, make: 'Toyota', model: 'Corolla', year: 2021, city: 'Seattle', seats: 5,
      transmission: 'automatic', dailyRateCents: 4500, listed: true,
      description: 'Quiet commuter car with CarPlay. Pickup in Capitol Hill.' },
    { id: 2, ownerId: 1, make: 'Subaru', model: 'Outback', year: 2020, city: 'Seattle', seats: 5,
      transmission: 'automatic', dailyRateCents: 6200, listed: true,
      description: 'All-wheel drive, roof rack and ski box for mountain trips.' },
    { id: 3, ownerId: 2, make: 'Honda', model: 'Civic', year: 2019, city: 'Portland', seats: 5,
      transmission: 'manual', dailyRateCents: 3900, listed: true,
      description: 'Economical and easy to park downtown.' },
    { id: 4, ownerId: 2, make: 'Tesla', model: 'Model 3', year: 2022, city: 'Seattle', seats: 5,
      transmission: 'automatic', dailyRateCents: 8900, listed: true,
      description: 'Long range. Please return with at least 20% charge.' },
    { id: 5, ownerId: 3, make: 'Ford', model: 'Transit Connect', year: 2018, city: 'Portland', seats: 7,
      transmission: 'automatic', dailyRateCents: 7400, listed: true,
      description: 'Seven seats or a lot of cargo space for moving day.' },
    { id: 6, ownerId: 3, make: 'Mazda', model: 'MX-5 Miata', year: 2017, city: 'Seattle', seats: 2,
      transmission: 'manual', dailyRateCents: 5600, listed: true,
      description: 'Soft top convertible. Small trunk, big smiles.' },
    { id: 7, ownerId: 1, make: 'Volkswagen', model: 'Golf', year: 2016, city: 'Seattle', seats: 5,
      transmission: 'manual', dailyRateCents: 3200, listed: false,
      description: 'Off the road until the new tyres arrive.' },
    { id: 8, ownerId: 2, make: 'Jeep', model: 'Wrangler', year: 2021, city: 'Denver', seats: 5,
      transmission: 'manual', dailyRateCents: 7900, listed: true,
      description: 'Four-wheel drive for trailheads. Dogs welcome.' },
  ];

  const bookings = [
    { id: 1, carId: 1, renterId: 4, startDate: dayFromToday(5), endDate: dayFromToday(8), days: 3,
      dailyRateCents: 4500, baseCents: 13500, discountCents: 0, rentalCents: 13500, feeCents: 1620,
      totalCents: 15120, currency: 'USD', status: 'confirmed' },
    { id: 2, carId: 2, renterId: 5, startDate: dayFromToday(10), endDate: dayFromToday(14), days: 4,
      dailyRateCents: 6200, baseCents: 24800, discountCents: 0, rentalCents: 24800, feeCents: 2976,
      totalCents: 27776, currency: 'USD', status: 'confirmed' },
    { id: 3, carId: 1, renterId: 5, startDate: dayFromToday(-20), endDate: dayFromToday(-17), days: 3,
      dailyRateCents: 4500, baseCents: 13500, discountCents: 0, rentalCents: 13500, feeCents: 1620,
      totalCents: 15120, currency: 'USD', status: 'confirmed' },
    { id: 4, carId: 4, renterId: 4, startDate: dayFromToday(3), endDate: dayFromToday(6), days: 3,
      dailyRateCents: 8900, baseCents: 26700, discountCents: 0, rentalCents: 26700, feeCents: 3204,
      totalCents: 29904, currency: 'USD', status: 'confirmed' },
    { id: 5, carId: 2, renterId: 6, startDate: dayFromToday(20), endDate: dayFromToday(22), days: 2,
      dailyRateCents: 6200, baseCents: 12400, discountCents: 0, rentalCents: 12400, feeCents: 1488,
      totalCents: 13888, currency: 'USD', status: 'cancelled', refundCents: 12400 },
  ];

  const createdAt = new Date(Date.now() - 60 * DAY_MS).toISOString();
  return {
    users,
    cars: cars.map((car) => ({ ...car, createdAt, updatedAt: createdAt })),
    bookings: bookings.map((booking) => ({ ...booking, createdAt, updatedAt: createdAt })),
  };
}

module.exports = { buildSeedData };
