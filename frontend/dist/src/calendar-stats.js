/* Calendar / dashboard event statistics. Pure functions (no DOM), unit-tested in tests/calendar-stats.mjs.

   An "event" is { date: 'YYYY-MM-DD', start?: 'HH:MM', booking: { status } }.
   Phase rules (one source of truth for the dashboard, the calendar and the event list):
     cancelled  booking.status === 'Cancelled'            (never counted)
     completed  booking.status === 'Completed' OR the event date has passed
     upcoming   today or a later date, and not completed
   Events without a date are ignored. */

export const SCOPES = ['All', 'Upcoming', 'Completed'];

export function eventPhase(e, todayKey) {
  const status = e.booking?.status;
  if (status === 'Cancelled') return 'cancelled';
  if (status === 'Completed' || (e.date && e.date < todayKey)) return 'completed';
  return 'upcoming';
}

export const isActive = (e) => Boolean(e.date) && e.booking?.status !== 'Cancelled';

/** `prefix` is 'YYYY-MM'. */
export const inMonth = (e, prefix) => Boolean(e.date) && e.date.startsWith(prefix);

export function sortEvents(list) {
  return [...list].sort((a, b) => (a.date + (a.start || '99:99')).localeCompare(b.date + (b.start || '99:99')));
}

export function filterByScope(events, scope, todayKey) {
  return events.filter(
    (e) => isActive(e) && (scope === 'All' || eventPhase(e, todayKey) === scope.toLowerCase()),
  );
}

/** Counts for one month: how many events, how many still to come, how many done. */
export function monthStats(events, prefix, todayKey) {
  const month = events.filter((e) => isActive(e) && inMonth(e, prefix));
  const upcoming = month.filter((e) => eventPhase(e, todayKey) === 'upcoming').length;
  return {total: month.length, upcoming, completed: month.length - upcoming};
}

/** Tab counts shown on All / Upcoming / Completed. */
export const scopeCounts = (monthEvents, todayKey) => ({
  All: monthEvents.length,
  Upcoming: monthEvents.filter((e) => eventPhase(e, todayKey) === 'upcoming').length,
  Completed: monthEvents.filter((e) => eventPhase(e, todayKey) === 'completed').length,
});
