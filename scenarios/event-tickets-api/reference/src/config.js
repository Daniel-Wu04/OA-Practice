// Runtime settings for the API.
// Money is always stored as whole numbers in the smallest currency unit (pence).
module.exports = {
  port: Number(process.env.PORT) || 3000,
  currency: 'GBP',

  // Booking fee added to every paid ticket, as a fraction of the ticket price.
  serviceFeeRate: 0.1,

  // Paid tickets never carry a booking fee lower than this.
  minimumFeeCents: 50,

  maxTicketsPerOrder: 6,
};
