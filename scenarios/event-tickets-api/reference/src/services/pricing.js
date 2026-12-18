const config = require('../config');

// All amounts are integers in pence, so no floating-point totals are stored.

// Booking fee for one ticket. Free tickets carry no fee.
function feePerTicket(unitPriceCents) {
  if (unitPriceCents === 0) {
    return 0;
  }
  const fee = Math.round(unitPriceCents * config.serviceFeeRate);
  return Math.max(fee, config.minimumFeeCents);
}

function calculateOrderPrice(unitPriceCents, quantity) {
  const subtotalCents = unitPriceCents * quantity;
  const feeCents = feePerTicket(unitPriceCents) * quantity;
  return {
    subtotalCents,
    feeCents,
    totalCents: subtotalCents + feeCents,
  };
}

module.exports = { feePerTicket, calculateOrderPrice };
