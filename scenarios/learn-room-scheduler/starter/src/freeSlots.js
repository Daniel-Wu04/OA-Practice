'use strict';

/**
 * Free time in a meeting room.
 */

/**
 * The free stretches of time in `room` between opening and closing time,
 * earliest first. Stretches shorter than `minutes` are left out.
 *
 * @param {import('./schedule').Schedule} schedule
 * @param {string} room
 * @param {number} minutes the shortest stretch worth listing (a whole number, at least 1)
 * @returns {Array<{ start: string, end: string }>} times as "HH:MM"
 */
function findFreeSlots(schedule, room, minutes) {
  throw new Error('Not implemented');
}

module.exports = { findFreeSlots };
