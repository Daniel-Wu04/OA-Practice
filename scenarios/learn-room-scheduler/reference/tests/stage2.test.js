const { Schedule, findFreeSlots } = require('../src');

describe('findFreeSlots', () => {
  let schedule;

  beforeEach(() => {
    schedule = new Schedule();
  });

  test('returns the whole opening day for an empty room', () => {
    expect(findFreeSlots(schedule, 'Atlas', 30)).toEqual([{ start: '08:00', end: '18:00' }]);
  });

  test('lists the gaps between bookings, earliest first', () => {
    schedule.book({ room: 'Atlas', start: '13:00', end: '14:30', title: 'Workshop' });
    schedule.book({ room: 'Atlas', start: '09:00', end: '10:00', title: 'Standup' });

    expect(findFreeSlots(schedule, 'Atlas', 30)).toEqual([
      { start: '08:00', end: '09:00' },
      { start: '10:00', end: '13:00' },
      { start: '14:30', end: '18:00' },
    ]);
  });

  test('leaves out gaps shorter than the requested length', () => {
    schedule.book({ room: 'Atlas', start: '09:00', end: '10:00' });
    schedule.book({ room: 'Atlas', start: '13:00', end: '14:30' });

    expect(findFreeSlots(schedule, 'Atlas', 90)).toEqual([
      { start: '10:00', end: '13:00' },
      { start: '14:30', end: '18:00' },
    ]);
    expect(findFreeSlots(schedule, 'Atlas', 181)).toEqual([{ start: '14:30', end: '18:00' }]);
  });

  test('treats back-to-back meetings as one busy stretch', () => {
    schedule.book({ room: 'Atlas', start: '09:00', end: '10:00' });
    schedule.book({ room: 'Atlas', start: '10:00', end: '11:00' });

    expect(findFreeSlots(schedule, 'Atlas', 15)).toEqual([
      { start: '08:00', end: '09:00' },
      { start: '11:00', end: '18:00' },
    ]);
  });

  test('only looks at the requested room', () => {
    schedule.book({ room: 'Borealis', start: '08:00', end: '18:00' });
    schedule.book({ room: 'Atlas', start: '12:00', end: '13:00' });

    expect(findFreeSlots(schedule, 'Atlas', 30)).toEqual([
      { start: '08:00', end: '12:00' },
      { start: '13:00', end: '18:00' },
    ]);
  });

  test('shows the time of a cancelled meeting as free again', () => {
    const standup = schedule.book({ room: 'Atlas', start: '10:00', end: '11:00', title: 'Standup' });
    schedule.book({ room: 'Atlas', start: '14:00', end: '15:00', title: 'Review' });
    schedule.cancel(standup.id);

    expect(findFreeSlots(schedule, 'Atlas', 30)).toEqual([
      { start: '08:00', end: '14:00' },
      { start: '15:00', end: '18:00' },
    ]);
  });

  test('returns an empty list when the room is booked all day', () => {
    schedule.book({ room: 'Atlas', start: '08:00', end: '18:00' });

    expect(findFreeSlots(schedule, 'Atlas', 1)).toEqual([]);
  });
});
