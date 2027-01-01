import assert from 'node:assert/strict';
import {rangeDates, filterBookings, summarize, toCsv, paginate} from '../src/booking-reports.js';

const now = new Date(2026, 11, 13); // 13 Dec 2026
assert.deepEqual(rangeDates('This month', now), ['2026-12-01', '2026-12-31']);
assert.deepEqual(rangeDates('Last 30 days', now), ['2026-11-14', '2026-12-13']);
assert.deepEqual(rangeDates('This year', now), ['2026-01-01', '2026-12-31']);
assert.deepEqual(rangeDates('All time', now), ['', '']);

const mk = (ref, date, eventDate, occasion, status, price = 100000, pay = 0) => ({
  ref, name: 'N ' + ref, date, eventDate, occasion, status, price, payments: pay ? [{amount: pay}] : [], package: {name: 'Gold'},
});
const list = [
  mk('A', '2026-12-09', '2026-12-20', 'Wedding', 'Pending', 100000, 40000),
  mk('B', '2026-11-01', '2027-01-05', 'Birthday', 'Confirmed'),
  mk('C', '2026-12-13', '2026-12-01', 'Wedding', 'Completed', 50000, 50000),
  mk('D', '2026-12-13', '', 'Engagement', 'Cancelled'),
];
const f = (o) => filterBookings(list, {range: 'All time', basis: 'created', occasion: 'All', status: 'All', ...o}, now).map((b) => b.ref).join('');
assert.equal(f({}), 'ABCD');
assert.equal(f({range: 'This month'}), 'ACD');
assert.equal(f({occasion: 'Wedding'}), 'AC');
assert.equal(f({status: 'Cancelled'}), 'D');
assert.equal(f({basis: 'event', range: 'This month'}), 'AC', 'event basis ignores bookings with no event date');
assert.equal(f({range: 'Custom', from: '2026-12-10', to: '2026-12-13'}), 'CD');

const s = summarize(list, now);
assert.equal(s.count, 4);
assert.equal(s.byStatus.Pending, 1);
assert.equal(s.byOccasion.Wedding, 2);
assert.equal(s.upcoming, 2, 'A and B are upcoming; completed/cancelled are not');
assert.equal(s.collected, 90000);
assert.equal(s.value - s.collected, s.outstanding);

const csv = toCsv([{...list[0], name: '=HYPERLINK("x")', location: 'Hall, "Main"'}], true);
assert.ok(csv.startsWith('﻿Reference,Client'));
assert.ok(csv.includes("'=HYPERLINK"), 'formulas are neutralised');
assert.ok(csv.includes('"Hall, ""Main"""'), 'commas and quotes are escaped');
assert.ok(csv.split('\r\n')[0].endsWith('Total,Paid,Balance'));
assert.ok(!toCsv(list, false).split('\r\n')[0].includes('Balance'));

const pages = paginate(Array.from({length: 60}, (_, i) => i));
assert.deepEqual(pages.map((p) => p.length), [13, 25, 22]);
assert.equal(paginate([]).length, 1);
console.log('report tests passed');
