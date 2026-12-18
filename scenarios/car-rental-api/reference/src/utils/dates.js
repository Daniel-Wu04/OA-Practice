// Rental dates are whole calendar days, written YYYY-MM-DD and read as UTC.
// A booking covers its start day up to, but not including, its end day (the
// day the car is returned).
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toTime(day) {
  return Date.parse(`${day}T00:00:00Z`);
}

// Returns the day as a clean YYYY-MM-DD string, or null when the value is not
// a real calendar day.
function parseDay(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim();
  if (!DAY_PATTERN.test(text)) {
    return null;
  }
  // Impossible days such as 2027-02-31 can roll over into the next month, so
  // only accept a day that survives the round trip unchanged.
  const time = toTime(text);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== text) {
    return null;
  }
  return text;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

// Whole days from one day to another; negative when `to` comes first.
function daysBetween(from, to) {
  return Math.round((toTime(to) - toTime(from)) / DAY_MS);
}

module.exports = { parseDay, today, daysBetween };
