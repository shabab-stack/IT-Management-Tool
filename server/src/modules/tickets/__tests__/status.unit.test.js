/**
 * Unit tests for the ticket status machine (FR-TKT-03). Pure — no DB.
 */
import { canTransition, TRANSITIONS } from '../status.js';

describe('canTransition()', () => {
  it('allows the documented forward flow', () => {
    expect(canTransition('OPEN', 'IN_PROGRESS')).toBe(true);
    expect(canTransition('IN_PROGRESS', 'PENDING')).toBe(true);
    expect(canTransition('PENDING', 'RESOLVED')).toBe(true);
    expect(canTransition('RESOLVED', 'CLOSED')).toBe(true);
  });

  it('allows sensible back-steps and reopening a resolved ticket', () => {
    expect(canTransition('PENDING', 'IN_PROGRESS')).toBe(true);
    expect(canTransition('RESOLVED', 'IN_PROGRESS')).toBe(true);
    expect(canTransition('IN_PROGRESS', 'OPEN')).toBe(true);
  });

  it('treats a same-status move as a no-op (allowed)', () => {
    expect(canTransition('OPEN', 'OPEN')).toBe(true);
  });

  it('forbids skipping straight from OPEN to CLOSED', () => {
    expect(canTransition('OPEN', 'CLOSED')).toBe(false);
  });

  it('a CLOSED ticket can only be reopened to OPEN', () => {
    expect(TRANSITIONS.CLOSED).toEqual(['OPEN']);
    expect(canTransition('CLOSED', 'OPEN')).toBe(true);          // reopen
    expect(canTransition('CLOSED', 'IN_PROGRESS')).toBe(false);  // not directly
    expect(canTransition('CLOSED', 'PENDING')).toBe(false);
  });
});
