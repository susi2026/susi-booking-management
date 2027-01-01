/* Mini events: small shoots sold as ready-made cards (Model Shoot, Birthday, ...).
   Pure helpers, shared by the Mini Events page, the bill and the tests. No DOM. */
import {paymentLabel} from './data-store.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Items a customer can keep or skip, built from a card's "included" list. */
export const itemsFromEvent = (event) => (event?.details || []).map((text) => ({text, included: true}));

export const miniTotal = (b) => num(b.price) + num(b.extra);
export const miniPaid = (b) => (b.payments || []).reduce((s, p) => s + num(p.amount), 0);
export const miniBalance = (b) => miniTotal(b) - miniPaid(b);

export const miniStatus = (b) => {
  const due = miniBalance(b);
  if (miniTotal(b) > 0 && due <= 0) return 'Fully paid';
  return miniPaid(b) > 0 ? 'Part paid' : 'Unpaid';
};

/** "1st payment", "2nd payment" ... and "Final payment" for the last one that clears the balance. */
export function miniPaymentLabel(b, index) {
  const list = b.payments || [];
  if (index > 0 && index === list.length - 1 && miniBalance(b) <= 0) return 'Final payment';
  return paymentLabel(index + 1);
}

/** Next booking reference: MINI-001, MINI-002, ... */
export const nextMiniRef = (bookings) => {
  const top = bookings.reduce((n, b) => Math.max(n, Number(String(b.ref || '').replace(/\D/g, '')) || 0), 0);
  return `MINI-${String(top + 1).padStart(3, '0')}`;
};

/** First problem with the payment rows, or '' when they are fine. */
export function miniPaymentError(b) {
  for (const [i, p] of (b.payments || []).entries()) {
    if (!(num(p.amount) > 0)) return {key: `${i}.amount`, msg: 'Enter a payment greater than zero.'};
    if (!p.date) return {key: `${i}.date`, msg: 'Select a payment date.'};
  }
  if (miniPaid(b) > miniTotal(b)) return {key: '', msg: 'Payments cannot exceed the total.'};
  return null;
}

/** Fill in fields that older saved mini bookings (2.7.0) do not have. */
export function normalizeMiniBooking(b, events = []) {
  const event = events.find((e) => e.id === b.eventId);
  return {
    ...b,
    ref: b.ref || '',
    start: b.start || '',
    end: b.end || '',
    extra: num(b.extra),
    extraNote: b.extraNote || '',
    location: b.location || '',
    items: Array.isArray(b.items) ? b.items : itemsFromEvent(event),
    payments: Array.isArray(b.payments) ? b.payments : [],
  };
}

/** "09:30 – 11:00", "09:30" or "Time not set" (older bookings). */
export const miniTimeText = (b) => (b.start ? (b.end ? `${b.start} – ${b.end}` : b.start) : 'Time not set');
