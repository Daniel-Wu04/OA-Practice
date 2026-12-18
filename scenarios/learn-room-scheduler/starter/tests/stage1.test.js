const { toMinutes, toClock, Schedule } = require('../src');

describe('clock', () => {
  test('converts between "HH:MM" and minutes since midnight', () => {
    expect(toMinutes('00:00')).toBe(0);
    expect(toMinutes('09:30')).toBe(570);
    expect(toMinutes('23:59')).toBe(1439);
    expect(toClock(570)).toBe('09:30');
    expect(toClock(toMinutes('18:05'))).toBe('18:05');
  });

  test('rejects text that is not a time of day', () => {
    for (const text of ['9:30', '24:00', '12:60', 'noon', '']) {
      expect(() => toMinutes(text)).toThrow();
    }
  });
});

describe('Schedule', () => {
  let schedule;

  beforeEach(() => {
    schedule = new Schedule();
  });

  test('books a room and returns the booking', () => {
    const booking = schedule.book({ room: 'Atlas', start: '10:00', end: '11:00', title: 'Standup' });

    expect(booking).toEqual({ id: 1, room: 'Atlas', title: 'Standup', start: '10:00', end: '11:00' });
    expect(schedule.bookingsFor('Atlas')).toEqual([booking]);
  });

  test('rejects a booking that overlaps another in the same room', () => {
    schedule.book({ room: 'Atlas', start: '10:00', end: '11:00' });

    expect(() => schedule.book({ room: 'Atlas', start: '10:30', end: '11:30' })).toThrow(
      'Atlas is already booked from 10:00 to 11:00',
    );
    expect(() => schedule.book({ room: 'Atlas', start: '09:00', end: '12:00' })).toThrow('already booked');
  });

  test('allows the same time in a different room', () => {
    schedule.book({ room: 'Atlas', start: '10:00', end: '11:00' });

    expect(() => schedule.book({ room: 'Borealis', start: '10:00', end: '11:00' })).not.toThrow();
  });

  test('allows back-to-back meetings in the same room', () => {
    schedule.book({ room: 'Atlas', start: '10:00', end: '11:00', title: 'Planning' });
    schedule.book({ room: 'Atlas', start: '11:00', end: '12:00', title: 'Review' });

    expect(schedule.bookingsFor('Atlas').map((b) => b.title)).toEqual(['Planning', 'Review']);
  });

  test('rejects a booking that does not end after it starts', () => {
    expect(() => schedule.book({ room: 'Atlas', start: '11:00', end: '10:00' })).toThrow('must end after it starts');
    expect(() => schedule.book({ room: 'Atlas', start: '10:00', end: '10:00' })).toThrow('must end after it starts');
  });

  test('rejects bookings outside opening hours', () => {
    expect(() => schedule.book({ room: 'Atlas', start: '07:30', end: '08:30' })).toThrow('outside opening hours');
    expect(() => schedule.book({ room: 'Atlas', start: '17:30', end: '18:30' })).toThrow('outside opening hours');
    expect(schedule.bookingsFor('Atlas')).toEqual([]);
  });

  test('accepts a booking that fills the whole opening day', () => {
    const booking = schedule.book({ room: 'Atlas', start: '08:00', end: '18:00', title: 'Offsite' });

    expect(booking).toMatchObject({ start: '08:00', end: '18:00' });
  });

  test("lists a room's bookings, earliest first", () => {
    schedule.book({ room: 'Atlas', start: '15:00', end: '16:00', title: 'Retro' });
    schedule.book({ room: 'Atlas', start: '09:00', end: '09:30', title: 'Standup' });
    schedule.book({ room: 'Borealis', start: '08:00', end: '09:00', title: 'Interview' });

    expect(schedule.bookingsFor('Atlas').map((b) => b.title)).toEqual(['Standup', 'Retro']);
  });

  test('cancels a booking by its id', () => {
    const booking = schedule.book({ room: 'Atlas', start: '10:00', end: '11:00', title: 'Standup' });

    expect(schedule.cancel(booking.id)).toBe(true);
    expect(schedule.cancel(999)).toBe(false);
  });
});
