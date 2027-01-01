import assert from 'node:assert/strict';
import {phoneError, phoneListError, emailError, nameError, dateError, timeOrderError} from '../src/form-validators.js';

for (const ok of ['0771234567', '077 123 4567', '077-123-4567', '+94 77 123 4567', '+94771234567', '0094771234567', '94771234567', '011 2 345 678', '+1 415 555 2671', '(077) 1234567'])
  assert.equal(phoneError(ok, true), '', ok);
for (const bad of ['123', '077123456', '07712345678', 'abc', '077 123 456a', '+94 77 123 456', '+12', '0771234567890123'])
  assert.notEqual(phoneError(bad, true), '', bad);
assert.equal(phoneError('', false), '');
assert.match(phoneError('', true), /Enter the phone/);

assert.equal(phoneListError('+94 77 5591068, +94 77 0517625'), '');
assert.equal(phoneListError('0775591068 / 0770517625'), '');
assert.match(phoneListError('0775591068, 12'), /“12”/);
assert.match(phoneListError('  '), /at least one/);

for (const ok of ['a@b.lk', 'susidigital20@gmail.com', 'first.last+tag@mail.example.com']) assert.equal(emailError(ok), '', ok);
for (const bad of ['a@b', 'a b@c.lk', '@c.lk', 'a@.lk', 'a@b.c', 'x'.repeat(250) + '@b.lk']) assert.notEqual(emailError(bad), '', bad);
assert.equal(emailError(''), '');
assert.notEqual(emailError('', true), '');

assert.equal(nameError('Nimali Perera'), '');
assert.equal(nameError('Ng'), '');
assert.equal(nameError('சுசி'), '', 'non-Latin names are fine');
for (const bad of ['', ' ', 'A', '1234', '<b>', 'x'.repeat(81)]) assert.notEqual(nameError(bad), '', bad);

assert.equal(dateError('2026-12-13'), '');
assert.notEqual(dateError('2026-13-40'), '');
assert.notEqual(dateError('1999-01-01'), '');
assert.notEqual(dateError('', true), '');
assert.equal(timeOrderError('09:00', '17:00'), '');
assert.equal(timeOrderError('', '17:00'), '');
assert.notEqual(timeOrderError('17:00', '09:00'), '');
assert.notEqual(timeOrderError('09:00', '09:00'), '');
console.log('validator tests passed');
{
  const {cleanPhone, phoneError} = await import('../src/form-validators.js');
  assert.equal(cleanPhone('077abc 123-4567x'), '077 123-4567');
  assert.equal(cleanPhone('+94 (77) 1234567'), '+94 (77) 1234567');
  assert.equal(cleanPhone('0771234567, abc/0112345678', true), '0771234567, /0112345678');
  assert.ok(phoneError('hello', true));
  assert.ok(phoneError('07712abc', true));
  console.log('phone clean tests passed');
}
