# Room scheduler

A small booking engine for an office's meeting rooms. It books rooms for meetings, refuses clashes and, from stage 2, finds the free time left in a room.

Work through the stages in order; the current stage is shown in the app.

## Rules

- Times are `"HH:MM"` strings on a 24-hour clock, for example `"09:30"`. Inside the engine a time is a number of minutes since midnight (`"09:30"` is 570), which is easy to compare and subtract.
- The building is open from 08:00 to 18:00. A booking must start and end within opening hours; a booking from 08:00 to 18:00 is fine.
- A booking must end after it starts.
- A booking runs from its start time up to, but not including, its end time. Two bookings in the same room clash when they share at least one minute, so back-to-back meetings (10:00–11:00, then 11:00–12:00) are fine.
- Bookings in different rooms never clash.

## API

```js
const { Schedule } = require('./src');

const schedule = new Schedule();
const standup = schedule.book({ room: 'Atlas', start: '09:00', end: '09:30', title: 'Standup' });
// -> { id: 1, room: 'Atlas', title: 'Standup', start: '09:00', end: '09:30' }

schedule.bookingsFor('Atlas'); // the room's bookings, earliest first
schedule.cancel(standup.id);   // removes the booking: true, or false when there is no booking with that id
```

`book` throws an `Error` with a message saying what is wrong when a booking breaks one of the rules above.

## Code

| File | Contents |
| --- | --- |
| `src/clock.js` | `toMinutes(time)` and `toClock(minutes)` |
| `src/schedule.js` | `Schedule` (`book`, `cancel`, `bookingsFor`) and the opening hours `OPENS_AT` and `CLOSES_AT` |
| `src/freeSlots.js` | `findFreeSlots` (stage 2) |
| `src/index.js` | Re-exports everything above |

Tests live in `tests/`, one file per stage. Don't edit this README or anything in `tests/`.

Run the tests with the **Run tests** button.
