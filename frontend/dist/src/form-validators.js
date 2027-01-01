/* Field validators. Pure functions returning '' when valid or a short message, so the same rules
   serve booking, customer, profile, settings and package forms (and are unit-tested). */

const digitsOf = (s) => String(s ?? '').replace(/\D/g, '');

/** Sri Lankan numbers (07x xxx xxxx, 011 xxx xxxx, +94 …) or any international +number of 8–15 digits. */
export function phoneError(value, required = false) {
  const v = String(value ?? '').trim();
  if (!v) return required ? 'Enter the phone number.' : '';
  if (!/^\+?[\d\s\-()]+$/.test(v)) return 'Use digits only (spaces, + and - are fine).';
  let d = digitsOf(v);
  if (v.startsWith('+') && !d.startsWith('94')) return d.length >= 8 && d.length <= 15 ? '' : 'Enter a valid international number.';
  if (d.startsWith('0094')) d = d.slice(4);
  else if (d.startsWith('94') && d.length === 11) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  if (/^(\d)\1+$/.test(d)) return 'That does not look like a real phone number.';
  if (d.length === 9 && d[0] === '7' && !/^7[0-9]/.test(d)) return 'Enter a valid mobile number, e.g. 077 123 4567.';
  return /^\d{9}$/.test(d) ? '' : 'Enter a valid number, e.g. 077 123 4567 or +94 77 123 4567.';
}

/** Removes everything a phone field may not contain (letters, symbols). */
export const cleanPhone = (value, allowList = false) =>
  String(value ?? '').replace(allowList ? /[^\d+\-()\s,;/]/g : /[^\d+\-()\s]/g, '');

/** Several numbers separated by commas / semicolons / slashes (studio contact line). */
export function phoneListError(value, required = true) {
  const parts = String(value ?? '').split(/[,;/]/).map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return required ? 'Enter at least one phone number.' : '';
  for (const p of parts) {
    const e = phoneError(p, true);
    if (e) return `“${p}”: ${e}`;
  }
  return '';
}

export function emailError(value, required = false) {
  const v = String(value ?? '').trim();
  if (!v) return required ? 'Enter an email address.' : '';
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Enter a valid email, e.g. name@example.com.';
}

export function nameError(value, label = 'name') {
  const v = String(value ?? '').trim();
  if (!v) return `Enter the ${label}.`;
  if (v.length < 2) return `The ${label} is too short.`;
  if (v.length > 80) return `The ${label} is too long (80 characters max).`;
  if (!/\p{L}/u.test(v)) return `The ${label} must contain letters.`;
  if (/[<>]/.test(v)) return `The ${label} cannot contain < or >.`;
  return '';
}

export function dateError(value, required = false) {
  const v = String(value ?? '');
  if (!v) return required ? 'Select a date.' : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) return 'Enter a valid date.';
  const y = Number(v.slice(0, 4));
  return y >= 2000 && y <= 2100 ? '' : 'Enter a date between 2000 and 2100.';
}

/** Both times optional; if both are set the end must be after the start. */
export function timeOrderError(start, end, label = 'End time') {
  return start && end && end <= start ? `${label} must be after the start time.` : '';
}
