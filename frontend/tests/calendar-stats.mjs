import assert from 'node:assert/strict';
import {eventPhase, filterByScope, monthStats, scopeCounts, sortEvents, inMonth} from '../src/calendar-stats.js';

const T = '2026-12-17';
const ev = (date, status = 'Pending', start = '') => ({date, start, booking: {status}});
const list = [
  ev('2026-12-09'), //                 past, pending      → completed (date passed)
  ev('2026-12-15', 'Confirmed'), //    past               → completed
  ev('2026-12-17'), //                 today              → upcoming
  ev('2026-12-23', 'Confirmed'), //    future             → upcoming
  ev('2026-12-28', 'Completed'), //    future but marked  → completed
  ev('2026-12-20', 'Cancelled'), //    never counted
  ev(''), //                           no date: ignored
  ev('2027-01-05'), //                 other month
];
assert.equal(eventPhase(list[0], T), 'completed');
assert.equal(eventPhase(list[2], T), 'upcoming', 'today is still upcoming');
assert.equal(eventPhase(list[4], T), 'completed');
assert.equal(eventPhase(list[5], T), 'cancelled');

assert.deepEqual(monthStats(list, '2026-12', T), {total: 5, upcoming: 2, completed: 3});
assert.deepEqual(monthStats(list, '2027-01', T), {total: 1, upcoming: 1, completed: 0});
assert.deepEqual(monthStats(list, '2026-11', T), {total: 0, upcoming: 0, completed: 0});

assert.equal(filterByScope(list, 'All', T).length, 6);
assert.equal(filterByScope(list, 'Upcoming', T).length, 3);
assert.equal(filterByScope(list, 'Completed', T).length, 3);

const dec = list.filter((e) => inMonth(e, '2026-12') && e.booking.status !== 'Cancelled');
assert.deepEqual(scopeCounts(dec, T), {All: 5, Upcoming: 2, Completed: 3});
assert.equal(scopeCounts(dec, T).Upcoming + scopeCounts(dec, T).Completed, scopeCounts(dec, T).All);

assert.deepEqual(sortEvents([ev('2026-12-02', 'Pending', '15:00'), ev('2026-12-02', 'Pending', '09:00'), ev('2026-12-01')]).map((e) => e.date + e.start), ['2026-12-01', '2026-12-0209:00', '2026-12-0215:00']);
console.log('calendar stats tests passed');
