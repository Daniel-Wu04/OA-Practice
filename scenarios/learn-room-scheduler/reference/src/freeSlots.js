'use strict';

const { toMinutes, toClock } = require('./clock');
const { OPENS_AT, CLOSES_AT } = require('./schedule');

/**
 * Free time in a meeting room.
 */

/**
 * The free stretches of time in `room` between opening and closing time,
 * earliest first. Stretches shorter than `minutes` are left out.
 *
 * Walks the room's bookings in time order, keeping track of when the room
 * becomes free: each gap runs from there to the start of the next booking.
 * O(b log b) for b bookings in the room (the sort in `bookingsFor`).
 *
 * @param {import('./schedule').Schedule} schedule
 * @param {string} room
 * @param {number} minutes the shortest stretch worth listing (a whole number, at least 1)
 * @returns {Array<{ start: string, end: string }>} times as "HH:MM"
 */
function findFreeSlots(schedule, room, minutes) {
  const slots = [];
  let freeFrom = OPENS_AT;

  for (const booking of schedule.bookingsFor(room)) {
    const start = toMinutes(booking.start);
    if (start - freeFrom >= minutes) {
      slots.push({ start: toClock(freeFrom), end: booking.start });
    }
    freeFrom = Math.max(freeFrom, toMinutes(booking.end));
  }

  if (CLOSES_AT - freeFrom >= minutes) {
    slots.push({ start: toClock(freeFrom), end: toClock(CLOSES_AT) });
  }
  return slots;
}

module.exports = { findFreeSlots };
