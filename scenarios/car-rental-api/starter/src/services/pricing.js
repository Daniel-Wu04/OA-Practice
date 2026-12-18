const config = require('../config');

// Every amount is in whole cents, so totals never pick up floating-point dust.

// Price of renting a car for a number of days: the weekly discount comes off
// the rental price first, then the service fee is added on top.
function quoteRental(dailyRateCents, days) {
  const baseCents = dailyRateCents * days;
  const discountCents =
    days >= config.weeklyDiscountMinDays ? Math.round(baseCents * config.weeklyDiscountRate) : 0;
  const rentalCents = baseCents - discountCents;
  const feeCents = Math.round(rentalCents * config.serviceFeeRate);
  return { baseCents, discountCents, rentalCents, feeCents, totalCents: rentalCents + feeCents };
}

// Money returned when a renter cancels. The service fee is kept either way.
function refundFor(booking, daysUntilStart) {
  if (daysUntilStart >= config.fullRefundDays) {
    return booking.rentalCents;
  }
  return Math.round(booking.rentalCents / 2);
}

module.exports = { quoteRental, refundFor };
