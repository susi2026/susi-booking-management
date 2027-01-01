import assert from 'node:assert/strict';
import {itemsFromEvent, miniTotal, miniPaid, miniBalance, miniStatus, miniPaymentLabel, nextMiniRef, miniPaymentError, normalizeMiniBooking, miniTimeText} from '../src/mini-events.js';

const ev = {id: 'e1', name: 'Birthday', price: 20000, details: ['1.30 hour', 'Soft copy', '40 hard copies']};
assert.deepEqual(itemsFromEvent(ev).map((i) => i.included), [true, true, true]);
assert.deepEqual(itemsFromEvent(null), []);

const b = {price: 20000, extra: 2500, payments: []};
assert.equal(miniTotal(b), 22500);
assert.equal(miniStatus(b), 'Unpaid');
b.payments.push({amount: 10000, date: '2026-12-22'});
assert.equal(miniPaid(b), 10000);
assert.equal(miniBalance(b), 12500);
assert.equal(miniStatus(b), 'Part paid');
assert.equal(miniPaymentLabel(b, 0), '1st payment');
b.payments.push({amount: 12500, date: '2026-12-30'});
assert.equal(miniBalance(b), 0);
assert.equal(miniStatus(b), 'Fully paid');
assert.equal(miniPaymentLabel(b, 0), '1st payment');
assert.equal(miniPaymentLabel(b, 1), 'Final payment');

assert.equal(miniPaymentError(b), null);
assert.match(miniPaymentError({price: 100, payments: [{amount: 0, date: 'x'}]}).msg, /greater than zero/);
assert.match(miniPaymentError({price: 100, payments: [{amount: 5, date: ''}]}).msg, /date/);
assert.match(miniPaymentError({price: 100, payments: [{amount: 500, date: 'x'}]}).msg, /exceed/);

assert.equal(nextMiniRef([]), 'MINI-001');
assert.equal(nextMiniRef([{ref: 'MINI-007'}, {ref: 'MINI-002'}]), 'MINI-008');

const old = normalizeMiniBooking({id: 'x', eventId: 'e1', price: 5}, [ev]);
assert.equal(old.extra, 0);
assert.equal(old.items.length, 3);
assert.deepEqual(old.payments, []);
assert.equal(miniTimeText({start: '09:30', end: '11:00'}), '09:30 – 11:00');
assert.equal(miniTimeText({start: '09:30'}), '09:30');
assert.equal(miniTimeText({}), 'Time not set');
console.log('mini events tests passed');
