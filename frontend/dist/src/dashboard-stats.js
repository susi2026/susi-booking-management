// Dashboard calculations use saved booking creation dates, not event dates or income.
export const collectionOrder = ['Wedding', 'Engagement', 'Puberty Ceremony', 'Birthday'];
export const collectionAssets = {
  Wedding: 'wedding',
  Engagement: 'engagement',
  'Puberty Ceremony': 'puberty',
  Birthday: 'birthday',
};
export const periods = ['This Month', 'Last Month', 'Last 6 Months', 'This Year'];
const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = (d) => dateKey(d).slice(0, 7);
const monthLabel = (d) => d.toLocaleDateString('en-GB', {month: 'short'});
export function bookingAnalytics(
  bookings,
  period = 'Last 6 Months',
  now = new Date(),
  categories = collectionOrder,
) {
  const y = now.getFullYear(),
    m = now.getMonth();
  const daily = period === 'This Month' || period === 'Last Month';
  const start = daily
    ? new Date(y, m - (period === 'Last Month' ? 1 : 0), 1)
    : period === 'This Year'
      ? new Date(y, 0, 1)
      : new Date(y, m - 5, 1);
  const end = daily
    ? new Date(start.getFullYear(), start.getMonth() + 1, 1)
    : period === 'This Year'
      ? new Date(y + 1, 0, 1)
      : new Date(y, m + 1, 1);
  const valid = bookings.filter(
    (b) =>
      typeof b.date === 'string' &&
      b.date >= dateKey(start) &&
      b.date < dateKey(end) &&
      b.date <= dateKey(now),
  );
  const buckets = [];
  for (let d = new Date(start); d < end; daily ? d.setDate(d.getDate() + 1) : d.setMonth(d.getMonth() + 1)) {
    const key = daily ? dateKey(d) : monthKey(d);
    const future = key > (daily ? dateKey(now) : monthKey(now));
    buckets.push({
      key,
      label: daily ? String(d.getDate()) : monthLabel(d),
      count: future ? null : valid.filter((b) => (daily ? b.date === key : b.date.startsWith(key))).length,
    });
  }
  const names = [...new Set([...categories, ...valid.map((b) => b.occasion || 'Other')])];
  const groups = names.map((name) => ({
    name,
    count: valid.filter((b) => (b.occasion || 'Other') === name).length,
  }));
  return {buckets, groups, total: valid.length, daily};
}
