export function parseDateOnlyAsUTCNoon(
  value: string
) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    throw new Error('Invalid date-only value');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(
    Date.UTC(year, month - 1, day, 12)
  );

  if (date.toISOString().slice(0, 10) !== value) {
    throw new Error('Invalid date-only value');
  }

  return date;
}

export function addMonths(
  date: Date,
  months: number
) {
  const result = new Date(date);

  result.setMonth(
    result.getMonth() + months
  );

  return result;
}

export function addDaysToDateOnly(
  value: string,
  days: number
) {
  const result = parseDateOnlyAsUTCNoon(value);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}
