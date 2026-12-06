const locale = 'en-GB';

export const firstTrackerDate = '2000-01-01';
export const lastTrackerDate = '2100-12-31';

export function dateFromKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

export function dateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function weekStart(date) {
  return addDays(date, -((date.getDay() + 6) % 7));
}

export const fullDate = new Intl.DateTimeFormat(locale, {
  weekday: 'long', day: 'numeric', month: 'long',
});

const monthDay = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });

export function weekLabel(start) {
  const end = addDays(start, 6);
  const first = start.getMonth() === end.getMonth() ? start.getDate() : monthDay.format(start);
  return `${first} – ${monthDay.format(end)} ${end.getFullYear()}`;
}
