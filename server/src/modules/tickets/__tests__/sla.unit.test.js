/**
 * Unit tests for SLA deadline computation (FR-TKT-06). Pure — no DB.
 */
import { slaHoursFor, slaDeadline, SLA_HOURS } from '../sla.js';

describe('slaHoursFor()', () => {
  it.each([
    ['CRITICAL', 4],
    ['HIGH', 8],
    ['MEDIUM', 24],
    ['LOW', 72],
  ])('%s → %d hours', (priority, hours) => {
    expect(slaHoursFor(priority)).toBe(hours);
    expect(SLA_HOURS[priority]).toBe(hours);
  });

  it('defaults to 24h for an unknown/missing priority', () => {
    expect(slaHoursFor('BOGUS')).toBe(24);
    expect(slaHoursFor(undefined)).toBe(24);
  });
});

describe('slaDeadline()', () => {
  const from = new Date('2026-01-01T00:00:00Z');

  it('adds the priority window to the start time', () => {
    expect(slaDeadline('CRITICAL', from).toISOString()).toBe('2026-01-01T04:00:00.000Z');
    expect(slaDeadline('LOW', from).toISOString()).toBe('2026-01-04T00:00:00.000Z');
  });

  it('accepts a millisecond timestamp as the start', () => {
    expect(slaDeadline('HIGH', from.getTime()).toISOString()).toBe('2026-01-01T08:00:00.000Z');
  });

  it('defaults the start to now', () => {
    const before = Date.now();
    const deadline = slaDeadline('MEDIUM').getTime();
    expect(deadline).toBeGreaterThanOrEqual(before + 24 * 3.6e6 - 50);
  });
});
