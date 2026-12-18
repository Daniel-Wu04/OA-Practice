const { Schedule, findFreeSlots } = require('../src');

describe('room scheduler (hidden)', () => {
  let schedule;

  beforeEach(() => {
    schedule = new Schedule();
  });

  test('a cancelled booking is gone and its time can be booked again', () => {
    const standup = schedule.book({ room: 'Atlas', start: '10:00', end: '11:00', title: 'Standup' });
    schedule.cancel(standup.id);

    expect(schedule.bookingsFor('Atlas')).toEqual([]);
    expect(() => schedule.book({ room: 'Atlas', start: '10:00', end: '11:00', title: 'Demo' })).not.toThrow();
    expect(schedule.cancel(standup.id)).toBe(false);
  });

  test('a booking may start exactly when another ends, in either order', () => {
    schedule.book({ room: 'Atlas', start: '11:00', end: '12:00', title: 'Lunch talk' });
    schedule.book({ room: 'Atlas', start: '10:00', end: '11:00', title: 'Planning' });
    schedule.book({ room: 'Atlas', start: '12:00', end: '12:30', title: 'Wrap-up' });

    expect(schedule.bookingsFor('Atlas').map((b) => b.title)).toEqual(['Planning', 'Lunch talk', 'Wrap-up']);
  });

  test('rejects a booking that runs one minute past closing time', () => {
    expect(() => schedule.book({ room: 'Atlas', start: '17:00', end: '18:01' })).toThrow('outside opening hours');
    expect(() => schedule.book({ room: 'Atlas', start: '07:59', end: '09:00' })).toThrow('outside opening hours');
    expect(schedule.bookingsFor('Atlas')).toEqual([]);
  });

  test('findFreeSlots keeps a gap that is exactly the requested length', () => {
    schedule.book({ room: 'Atlas', start: '08:00', end: '10:00' });
    schedule.book({ room: 'Atlas', start: '10:30', end: '17:45' });

    expect(findFreeSlots(schedule, 'Atlas', 30)).toEqual([{ start: '10:00', end: '10:30' }]);
    expect(findFreeSlots(schedule, 'Atlas', 15)).toEqual([
      { start: '10:00', end: '10:30' },
      { start: '17:45', end: '18:00' },
    ]);
  });

  test('findFreeSlots handles bookings at opening and closing time', () => {
    schedule.book({ room: 'Atlas', start: '17:00', end: '18:00' });
    schedule.book({ room: 'Atlas', start: '08:00', end: '09:00' });

    expect(findFreeSlots(schedule, 'Atlas', 60)).toEqual([{ start: '09:00', end: '17:00' }]);
  });

  test('findFreeSlots does not change the schedule', () => {
    schedule.book({ room: 'Atlas', start: '12:00', end: '13:00', title: 'Lunch' });
    findFreeSlots(schedule, 'Atlas', 30);
    findFreeSlots(schedule, 'Atlas', 30);

    expect(schedule.bookingsFor('Atlas')).toEqual([{ id: 1, room: 'Atlas', title: 'Lunch', start: '12:00', end: '13:00' }]);
  });
});
