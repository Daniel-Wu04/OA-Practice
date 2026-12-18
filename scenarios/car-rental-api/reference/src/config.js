// Runtime settings for the API. Money is stored as whole cents everywhere.
module.exports = {
  port: Number(process.env.PORT) || 3000,
  currency: 'USD',

  // Platform fee added to every booking, as a share of the rental price.
  serviceFeeRate: 0.12,

  // Rentals of this many days or more get the weekly discount.
  weeklyDiscountMinDays: 7,
  weeklyDiscountRate: 0.1,

  // Longest rental that can be booked in one go.
  maxRentalDays: 30,

  // Cancelling at least this many days before the start refunds the whole rental
  // price; later cancellations refund half. The service fee is never refunded.
  fullRefundDays: 2,

  // Search results per page.
  defaultPageSize: 10,
  maxPageSize: 50,
};
