export function
formatDate(
  date: string | Date
) {

  const dateOnlyString =
    typeof date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(date);

  const dateValue =
    dateOnlyString
      ? new Date(`${date}T12:00:00.000Z`)
      : new Date(date);

  return new Intl
    .DateTimeFormat(
      'pt-BR',
      dateOnlyString
        ? { timeZone: 'UTC' }
        : undefined
    )
    .format(
      dateValue
    );
}
