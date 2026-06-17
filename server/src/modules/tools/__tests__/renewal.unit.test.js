/**
 * Unit tests for subscription renewal reminders (FR-TOOL-02). Pure — no DB.
 */
import { renewalRemindersDue, isRenewalReminderDue, REMINDER_DAYS } from '../renewal.js';

const asOf = new Date('2026-06-15T09:00:00Z');
const inDays = (days) => new Date(Date.UTC(2026, 5, 15 + days)).toISOString().slice(0, 10);

describe('renewalRemindersDue()', () => {
  it.each(REMINDER_DAYS)('fires the %d-day reminder exactly that many days before', (mark) => {
    expect(renewalRemindersDue(inDays(mark), asOf)).toEqual([mark]);
  });

  it('is silent on non-mark days', () => {
    expect(renewalRemindersDue(inDays(45), asOf)).toEqual([]);
    expect(renewalRemindersDue(inDays(1), asOf)).toEqual([]);
  });

  it('is silent for past renewals and missing dates', () => {
    expect(renewalRemindersDue(inDays(-7), asOf)).toEqual([]);
    expect(renewalRemindersDue(null, asOf)).toEqual([]);
  });

  it('ignores the time of day (date-only comparison)', () => {
    // renewal 30 calendar days out regardless of the hour on either side
    expect(renewalRemindersDue(inDays(30), new Date('2026-06-15T23:59:00Z'))).toEqual([30]);
  });
});

describe('isRenewalReminderDue()', () => {
  it('is true on a mark day and false otherwise', () => {
    expect(isRenewalReminderDue(inDays(7), asOf)).toBe(true);
    expect(isRenewalReminderDue(inDays(8), asOf)).toBe(false);
  });
});
