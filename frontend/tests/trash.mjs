import assert from 'node:assert/strict';
import {moveToTrash, restoreFromTrash, purge, emptyTrash, labelOf} from '../src/trash.js';

const mk = () => ({
  bookings: [{id: 'b1', name: 'Kamal', occasion: 'Wedding', ref: 'SUSI-1'}, {id: 'b2', name: 'Nimal', occasion: 'Birthday'}],
  customers: [{id: 'c1', name: 'Sara', phone: '0771234567'}],
  packages: [{id: 'p1', name: 'Gold', occasion: 'Wedding'}],
  miniEvents: [], miniBookings: [], albums: [{id: 'a1', name: 'Classic', size: '12x24'}],
  occasions: ['Wedding', 'Birthday'], weddingOccasions: ['Wedding'], occasionImages: {Wedding: 'data:image/png;base64,AA=='},
});

let s = mk();
const t1 = moveToTrash(s, 'booking', 'b1', new Date('2026-12-22T10:00:00Z'));
assert.equal(s.bookings.length, 1);
assert.equal(s.trash.length, 1);
assert.equal(t1.label, 'Kamal — Wedding (SUSI-1)');
assert.equal(moveToTrash(s, 'booking', 'nope'), null);
assert.equal(s.trash.length, 1);

assert.deepEqual(restoreFromTrash(s, t1.id), {ok: true});
assert.equal(s.bookings.length, 2);
assert.equal(s.trash.length, 0);
assert.equal(restoreFromTrash(s, 'gone').ok, false);

// restoring over an existing id is refused (no duplicates)
const t2 = moveToTrash(s, 'customer', 'c1');
s.customers.push({id: 'c1', name: 'Again'});
assert.equal(restoreFromTrash(s, t2.id).ok, false);
assert.equal(s.trash.length, 1);

// occasions keep their image and wedding flag
s = mk();
const t3 = moveToTrash(s, 'occasion', 'Wedding');
assert.deepEqual(s.occasions, ['Birthday']);
assert.equal(s.occasionImages.Wedding, undefined);
assert.equal(restoreFromTrash(s, t3.id).ok, true);
assert.deepEqual(s.occasions, ['Wedding', 'Birthday']);
assert.deepEqual(s.weddingOccasions, ['Wedding']);
assert.ok(s.occasionImages.Wedding);

// a package cannot come back before its occasion
s = mk();
const tp = moveToTrash(s, 'package', 'p1');
moveToTrash(s, 'occasion', 'Wedding');
assert.match(restoreFromTrash(s, tp.id).reason, /occasion first/);

// purge and empty
s = mk();
const a = moveToTrash(s, 'album', 'a1');
moveToTrash(s, 'customer', 'c1');
moveToTrash(s, 'booking', 'b2');
assert.equal(purge(s, a.id), true);
assert.equal(emptyTrash(s, 'customer'), 1);
assert.equal(s.trash.length, 1);
assert.equal(emptyTrash(s), 1);
assert.equal(s.trash.length, 0);
assert.equal(labelOf('album', {name: 'Classic', size: '12x24'}), 'Classic · 12x24');
console.log('trash tests passed');
