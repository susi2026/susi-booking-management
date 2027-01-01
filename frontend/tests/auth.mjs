import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sha256, createAuth, verifyPassword, validateNewPassword, hasCustomPassword, strength, DEFAULT_PASSWORD} from '../src/auth.js';

// The hand-written SHA-256 must match Node's reference implementation, including multi-block inputs.
for (const text of ['', 'abc', 'susi123', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(200), 'සුසි 📷']) {
  assert.equal(sha256(text), createHash('sha256').update(text).digest('hex'), `sha256 mismatch for length ${text.length}`);
}

// Default password until a custom one is saved.
const fresh = {};
assert.equal(hasCustomPassword(fresh), false);
assert.equal(verifyPassword(fresh, DEFAULT_PASSWORD), true);
assert.equal(verifyPassword(fresh, 'wrong'), false);

// Validation rules.
assert.match(validateNewPassword(fresh, 'nope', 'Studio2026', 'Studio2026'), /current password is incorrect/);
assert.match(validateNewPassword(fresh, DEFAULT_PASSWORD, 'short1', 'short1'), /at least 8/);
assert.match(validateNewPassword(fresh, DEFAULT_PASSWORD, 'onlyletters', 'onlyletters'), /letter and one number/);
assert.match(validateNewPassword(fresh, DEFAULT_PASSWORD, 'Studio2026', 'Studio2027'), /do not match/);
assert.equal(validateNewPassword(fresh, DEFAULT_PASSWORD, 'Studio2026', 'Studio2026'), '');

// After changing: only the new password works, the plain text is never stored, salts differ.
const settings = {auth: createAuth('Studio2026')};
assert.equal(hasCustomPassword(settings), true);
assert.equal(verifyPassword(settings, 'Studio2026'), true);
assert.equal(verifyPassword(settings, DEFAULT_PASSWORD), false);
assert.ok(!JSON.stringify(settings).includes('Studio2026'));
assert.notEqual(createAuth('Studio2026').salt, createAuth('Studio2026').salt);
assert.match(validateNewPassword(settings, 'Studio2026', 'Studio2026', 'Studio2026'), /different/);

assert.ok(strength('abc') < strength('Studio2026!'));
console.log('Passed: SHA-256 vectors, default password, validation rules, hashing and strength meter.');

// ---- 2.5: sign-in email, recovery code, reset, lockout ----
{
  const a = await import('../src/auth.js');
  const s = {};
  assert.ok(a.verifyLogin(s, 'SusiDigital20@Gmail.com ', 'susi123'), 'default email is case/space tolerant');
  assert.ok(!a.verifyLogin(s, 'admin', 'susi123'), 'old username no longer signs in');
  assert.ok(!a.verifyLogin(s, a.DEFAULT_EMAIL, 'wrong'));
  s.accountEmail = 'owner@susi.lk';
  assert.ok(a.verifyLogin(s, 'OWNER@susi.lk', 'susi123'));
  assert.ok(!a.verifyLogin(s, a.DEFAULT_EMAIL, 'susi123'));

  assert.equal(a.validateReset(s, 'owner@susi.lk', 'susi-reset-2026', 'newpass12', 'newpass12'), '');
  assert.match(a.validateReset(s, 'x@y.lk', a.DEFAULT_RECOVERY, 'newpass12', 'newpass12'), /do not match/);
  assert.match(a.validateReset(s, 'owner@susi.lk', 'WRONG', 'newpass12', 'newpass12'), /do not match/);
  assert.match(a.validateReset(s, 'owner@susi.lk', a.DEFAULT_RECOVERY, 'short1', 'short1'), /at least 8/);
  assert.match(a.validateReset(s, 'owner@susi.lk', a.DEFAULT_RECOVERY, 'onlyletters', 'onlyletters'), /letter and one number/);
  assert.match(a.validateReset(s, 'owner@susi.lk', a.DEFAULT_RECOVERY, 'newpass12', 'newpass13'), /do not match/);

  const code = a.generateRecoveryCode();
  assert.match(code, /^SUSI-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.notEqual(code, a.generateRecoveryCode());
  s.recovery = a.createRecovery(code);
  assert.ok(a.hasCustomRecovery(s));
  assert.ok(a.verifyRecovery(s, code.toLowerCase().replace(/-/g, ' ')), 'case and separators ignored');
  assert.ok(!a.verifyRecovery(s, a.DEFAULT_RECOVERY), 'default code stops working once a custom one exists');
  assert.ok(!JSON.stringify(s.recovery).includes(code), 'code is stored hashed');

  const lim = {};
  for (let i = 0; i < 4; i++) a.registerFailure(lim, 1000);
  assert.equal(a.lockRemaining(lim, 1000), 0);
  a.registerFailure(lim, 1000);
  assert.equal(a.lockRemaining(lim, 1000), 60);
  assert.equal(a.lockRemaining(lim, 61001), 0);
  console.log('Passed: email sign-in, recovery code, reset rules, lockout.');
}
