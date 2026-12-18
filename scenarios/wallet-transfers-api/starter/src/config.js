// Runtime settings for the wallet API.
// Every amount is a whole number of pence (2500 means £25.00), so money is
// never held in floating point.
module.exports = {
  port: Number(process.env.PORT) || 3000,
  currency: 'GBP',

  // Largest single card top-up, and largest single transfer.
  maxDepositCents: 500000,
  maxTransferCents: 250000,

  // The most one user may send in any rolling 24-hour window.
  dailyTransferLimitCents: 300000,

  // Transaction history paging.
  defaultPageSize: 10,
  maxPageSize: 50,

  // Shortest term the people search accepts.
  minSearchLength: 2,

  // Longest note a sender can attach to a transfer.
  maxNoteLength: 140,
};
