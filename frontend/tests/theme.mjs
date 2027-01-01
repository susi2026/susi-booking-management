import assert from 'node:assert/strict';
import {SIDEBAR_TONES, DEFAULT_TONE, isHex, normalizeTone, luminance, mix, customSidebarVars, readableOn} from '../src/sidebar-theme.js';

assert.equal(DEFAULT_TONE, 'espresso');
assert.ok(SIDEBAR_TONES.some((t) => t.id === DEFAULT_TONE));
assert.equal(new Set(SIDEBAR_TONES.map((t) => t.id)).size, SIDEBAR_TONES.length, 'tone ids are unique');
for (const t of SIDEBAR_TONES) assert.ok([t.a, t.b, t.accent].every(isHex), `${t.id} swatch colours`);

// untrusted / stale stored values fall back safely
assert.equal(normalizeTone('plum'), 'plum');
assert.equal(normalizeTone('#A1b2C3'), '#A1b2C3');
for (const bad of [undefined, null, 7, 'nope', '#fff', '#12345g', 'red; background:url(x)', '</style>']) assert.equal(normalizeTone(bad), DEFAULT_TONE);

assert.equal(luminance('#000000'), 0);
assert.ok(Math.abs(luminance('#ffffff') - 1) < 1e-9);
assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
assert.equal(readableOn('#ffffff'), '#1b1710');
assert.equal(readableOn('#101010'), '#ffffff');

const dark = customSidebarVars('#1b2a52');
const light = customSidebarVars('#f4efe6');
assert.equal(dark['--side-ink'], '#f6f1e8');
assert.equal(dark['--side-logo-filter'], 'none');
assert.equal(light['--side-ink'], '#1d1a16');
assert.equal(light['--side-logo-filter'], 'invert(1)');
for (const vars of [dark, light]) {
  assert.ok(Object.keys(vars).every((k) => k.startsWith('--side-')));
  assert.ok(Object.values(vars).every((v) => !/[;{}<>]/.test(v)), 'values cannot break out of a declaration');
}
console.log('theme tests passed');
