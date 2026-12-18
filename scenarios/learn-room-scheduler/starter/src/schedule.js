'use strict';

const { toMinutes, toClock } = require('./clock');

/** Opening hours of the building, in minutes since midnight. */
const OPENS_AT = toMinutes('08:00');
const CLOSES_AT = toMinutes('18:00');

/**
 * True when two time ranges share at least one minute.
 *
 * @param {{ start: number, end: number }} a
 * @param {{ start: number, end: number }} b
 */
function overlaps(a, b) {
  return a.start <= b.end && b.start <= a.end;
}

/** What callers see: the stored booking with its times as "HH:MM". */
function toView(booking) {
  return {
    id: booking.id,
    room: booking.room,
    title: booking.title,
    start: toClock(booking.start),
    end: toClock(booking.end),
  };
}

/** The meeting-room bookings for one day. */
class Schedule {
  constructor() {
    /** Stored bookings, with `start` and `end` in minutes since midnight. */
    this.bookings = [];
    this.nextId = 1;
  }

  /**
   * Books `room` from `start` to `end` ("HH:MM" times) and returns the new booking.
   * Throws when the times are invalid, fall outside opening hours, or clash with
   * another booking in the same room.
   *
   * @param {{ room: string, start: string, end: string, title?: string }} request
   * @returns {{ id: number, room: string, title: string, start: string, end: string }}
   */
  book({ room, start, end, title = '' }) {
    if (typeof room !== 'string' || room.trim() === '') {
      throw new Error('A booking needs a room');
    }
    const range = { start: toMinutes(start), end: toMinutes(end) };
    if (range.end <= range.start) {
      throw new Error(`A booking must end after it starts (${start}-${end})`);
    }
    if (range.start < OPENS_AT && range.end > CLOSES_AT) {
      throw new Error(`${start}-${end} is outside opening hours (${toClock(OPENS_AT)}-${toClock(CLOSES_AT)})`);
    }

    const clash = this.bookings.find((other) => other.room === room && overlaps(other, range));
    if (clash) {
      throw new Error(`${room} is already booked from ${toClock(clash.start)} to ${toClock(clash.end)}`);
    }

    const booking = { id: this.nextId, room, title, ...range };
    this.nextId += 1;
    this.bookings.push(booking);
    return toView(booking);
  }

  /**
   * Cancels the booking with this id.
   *
   * @param {number} id
   * @returns {boolean} false when there is no booking with this id
   */
  cancel(id) {
    const index = this.bookings.findIndex((booking) => booking.id === id);
    if (index === -1) {
      return false;
    }
    this.bookings.slice(index, 1);
    return true;
  }

  /**
   * The bookings for `room`, earliest first.
   *
   * @param {string} room
   */
  bookingsFor(room) {
    return this.bookings
      .filter((booking) => booking.room === room)
      .sort((a, b) => a.start - b.start)
      .map(toView);
  }
}

module.exports = { Schedule, OPENS_AT, CLOSES_AT };
