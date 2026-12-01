export const displayDate = new Intl.DateTimeFormat('en-ZA', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Johannesburg',
});

export function localDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return;
  const date = new Date(value + ':00+02:00');
  if (!Number.isFinite(date.getTime())) return;
  const roundTrip = new Date(date.getTime() + 7200000).toISOString().slice(0, 16);
  if (roundTrip === value) return date;
}
