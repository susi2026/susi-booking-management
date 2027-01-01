/* Booking reports: pure functions (no DOM) so they can be unit-tested.
   The Reports page, the CSV download and the printable PDF all use the same filtered list. */
import {total, paid, balance} from './data-store.js';

export const RANGES = ['All time', 'This month', 'Last 30 days', 'This year', 'Custom'];
export const BASIS = {created: 'Booking date', event: 'Event date'};

const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Inclusive [from, to] as YYYY-MM-DD strings; '' means open-ended. */
export function rangeDates(range, now = new Date(), from = '', to = '') {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (range === 'This month') return [dateKey(new Date(y, m, 1)), dateKey(new Date(y, m + 1, 0))];
  if (range === 'Last 30 days') return [dateKey(new Date(y, m, now.getDate() - 29)), dateKey(now)];
  if (range === 'This year') return [`${y}-01-01`, `${y}-12-31`];
  if (range === 'Custom') return [from || '', to || ''];
  return ['', ''];
}

export function filterBookings(bookings, f, now = new Date()) {
  const [from, to] = rangeDates(f.range, now, f.from, f.to);
  const field = f.basis === 'event' ? 'eventDate' : 'date';
  return bookings.filter((b) => {
    const d = String(b[field] || '');
    if (from && (!d || d < from)) return false;
    if (to && (!d || d > to)) return false;
    if (f.occasion && f.occasion !== 'All' && b.occasion !== f.occasion) return false;
    if (f.status && f.status !== 'All' && b.status !== f.status) return false;
    return true;
  });
}

export function summarize(list, now = new Date()) {
  const key = dateKey(now);
  const byStatus = {};
  const byOccasion = {};
  let value = 0;
  let collected = 0;
  let upcoming = 0;
  for (const b of list) {
    byStatus[b.status] = (byStatus[b.status] || 0) + 1;
    byOccasion[b.occasion] = (byOccasion[b.occasion] || 0) + 1;
    value += total(b);
    collected += paid(b);
    if (b.eventDate >= key && !['Completed', 'Cancelled'].includes(b.status)) upcoming++;
  }
  return {count: list.length, byStatus, byOccasion, value, collected, outstanding: value - collected, upcoming};
}

/** Spreadsheet formula injection: cells that start with = + - @ are prefixed so they stay text. */
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function reportRows(list, withPayments) {
  const head = ['Reference', 'Client', 'Phone', 'WhatsApp', 'Email', 'Occasion', 'Package', 'Event date', 'Location', 'Status', 'Booked on'];
  if (withPayments) head.push('Total', 'Paid', 'Balance');
  const rows = list.map((b) => {
    const r = [b.ref, b.name, b.phone, b.whatsapp, b.email, b.occasion, b.package?.name, b.eventDate, b.location, b.status, b.date];
    if (withPayments) r.push(total(b), paid(b), balance(b));
    return r;
  });
  return [head, ...rows];
}

export const toCsv = (list, withPayments) =>
  '﻿' + reportRows(list, withPayments).map((r) => r.map(cell).join(',')).join('\r\n');

/** Splits rows across A4 pages: the first page also carries the summary. */
export function paginate(list, first = 13, rest = 25) {
  const pages = [list.slice(0, first)];
  for (let i = first; i < list.length; i += rest) pages.push(list.slice(i, i + rest));
  return pages;
}
