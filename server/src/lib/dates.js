// Whole-day difference (UTC, date-only) from `asOf` to `date`.
// Positive = in the future, 0 = same calendar day, negative = past.
// Date-only avoids time-of-day / timezone flakiness for "N days before" rules.
export function daysUntil(date, asOf = new Date()) {
  const toUTCDate = (d) => {
    const x = new Date(d);
    return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
  };
  return Math.round((toUTCDate(date) - toUTCDate(asOf)) / 86_400_000);
}
