'use strict';

/**
 * Times of day. Outside the engine a time is a "HH:MM" string on a 24-hour clock;
 * inside it is a number of minutes since midnight, which is easy to compare and
 * subtract.
 */

const TIME_PATTERN = /^(\d{2}):(\d{2})$/;

/**
 * Minutes since midnight for a "HH:MM" time: "09:30" -> 570.
 *
 * @param {string} time
 * @returns {number}
 */
function toMinutes(time) {
  const match = TIME_PATTERN.exec(time);
  if (!match) {
    throw new Error(`Expected a time like "09:30", got ${JSON.stringify(time)}`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new Error(`"${time}" is not a time of day`);
  }
  return hours * 60 + minutes;
}

/**
 * The "HH:MM" time for a number of minutes since midnight: 570 -> "09:30".
 *
 * @param {number} minutes
 * @returns {string}
 */
function toClock(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

module.exports = { toMinutes, toClock };
