'use strict';

const { toMinutes, toClock } = require('./clock');
const { Schedule, OPENS_AT, CLOSES_AT } = require('./schedule');
const { findFreeSlots } = require('./freeSlots');

module.exports = { toMinutes, toClock, Schedule, OPENS_AT, CLOSES_AT, findFreeSlots };
