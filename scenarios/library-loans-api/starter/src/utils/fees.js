const { MS_PER_DAY } = require('./clock');

const DAILY_FEE_CENTS = 25;
const MAX_FEE_CENTS = 1000;

// Fee in cents for a loan returned at `returnedAt`. Each day or part of a day
// after the due date costs DAILY_FEE_CENTS, up to MAX_FEE_CENTS per loan.
function calculateOverdueFee(dueAt, returnedAt) {
  const lateMs = returnedAt.getTime() - dueAt.getTime();
  if (lateMs <= 0) {
    return 0;
  }
  const daysLate = Math.floor(lateMs / MS_PER_DAY) + 1;
  return Math.min(daysLate * DAILY_FEE_CENTS, MAX_FEE_CENTS);
}

module.exports = { DAILY_FEE_CENTS, MAX_FEE_CENTS, calculateOverdueFee };
