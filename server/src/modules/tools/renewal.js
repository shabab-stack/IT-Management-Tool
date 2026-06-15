import { daysUntil } from '../../lib/dates.js';

// FR-TOOL-02: subscription renewal reminders fire at 60, 30 and 7 days before the
// renewal date. Pure and date-only so it can be unit-tested and reused by the
// scheduled reminder job (which dedups by only acting when a mark is due "today").
export const REMINDER_DAYS = [60, 30, 7];

/** Which reminder marks are due as of `asOf` for a given renewal date (usually 0 or 1). */
export function renewalRemindersDue(renewalDate, asOf = new Date()) {
  if (!renewalDate) return [];
  const days = daysUntil(renewalDate, asOf);
  return REMINDER_DAYS.filter((mark) => mark === days);
}

/** Convenience boolean: is any reminder due today? */
export function isRenewalReminderDue(renewalDate, asOf = new Date()) {
  return renewalRemindersDue(renewalDate, asOf).length > 0;
}
