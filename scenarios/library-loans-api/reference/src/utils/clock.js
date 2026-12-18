// Single source of the current time. Tests pin it with setNow() so that due
// dates and fees are predictable.
const MS_PER_DAY = 24 * 60 * 60 * 1000;

let pinnedTime = null;

function now() {
  return pinnedTime === null ? new Date() : new Date(pinnedTime);
}

function setNow(value) {
  pinnedTime = new Date(value).getTime();
}

function reset() {
  pinnedTime = null;
}

function addDays(date, days) {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

module.exports = { MS_PER_DAY, now, setNow, reset, addDays };
