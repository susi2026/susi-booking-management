import assert from 'node:assert/strict';
import {pageBreakIndex, paginateSheets, fitFactor} from '../src/sheet-pagination.js';

const u = (bottom, keepWithNext = false) => ({bottom, keepWithNext});
assert.equal(pageBreakIndex([u(50), u(100), u(150)], 200), -1, 'everything fits');
assert.equal(pageBreakIndex([u(50), u(100), u(250)], 200), 2, 'third block moves');
// a heading directly before the block that does not fit travels with it
assert.equal(pageBreakIndex([u(50), u(100), u(150, true), u(250)], 200), 2);
// two stacked headings both move
assert.equal(pageBreakIndex([u(50), u(100, true), u(150, true), u(250)], 200), 1);
// never returns 0 (a sheet always keeps at least one block)
assert.equal(pageBreakIndex([u(500, true), u(600)], 200), 1);
assert.equal(fitFactor(900, 1000), 1);
assert.ok(Math.abs(fitFactor(1100, 1000) - 1000 / 1100) < 1e-9);
assert.equal(fitFactor(5000, 1000, 0.8), 0.8);
assert.equal(paginateSheets(null), 0);
assert.equal(paginateSheets({}), 0);
console.log('sheet pagination tests passed');
