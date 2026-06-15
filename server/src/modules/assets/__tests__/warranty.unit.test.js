/**
 * Unit tests for warranty-expiry alerting rule (FR-ASSET-04). Pure — no DB.
 */
import { isWarrantyExpiringSoon, assetsWithExpiringWarranty } from '../warranty.js';

const asOf = new Date('2026-06-15T12:00:00Z');
const plus = (days) => new Date(Date.UTC(2026, 5, 15 + days)).toISOString().slice(0, 10);

describe('isWarrantyExpiringSoon()', () => {
  it('flags warranties ending within the 30-day window', () => {
    expect(isWarrantyExpiringSoon(plus(1), asOf)).toBe(true);
    expect(isWarrantyExpiringSoon(plus(30), asOf)).toBe(true);  // boundary inclusive
    expect(isWarrantyExpiringSoon(plus(0), asOf)).toBe(true);   // expires today
  });

  it('does not flag warranties beyond the window', () => {
    expect(isWarrantyExpiringSoon(plus(31), asOf)).toBe(false);
    expect(isWarrantyExpiringSoon(plus(90), asOf)).toBe(false);
  });

  it('does not flag already-lapsed warranties or missing dates', () => {
    expect(isWarrantyExpiringSoon(plus(-1), asOf)).toBe(false);
    expect(isWarrantyExpiringSoon(null, asOf)).toBe(false);
    expect(isWarrantyExpiringSoon(undefined, asOf)).toBe(false);
  });

  it('honours a custom window', () => {
    expect(isWarrantyExpiringSoon(plus(45), asOf, 60)).toBe(true);
  });
});

describe('assetsWithExpiringWarranty()', () => {
  it('returns only the assets expiring within the window', () => {
    const assets = [
      { id: 'a', warranty_expires_at: plus(10) },
      { id: 'b', warranty_expires_at: plus(40) },
      { id: 'c', warranty_expires_at: null },
    ];
    expect(assetsWithExpiringWarranty(assets, asOf).map((a) => a.id)).toEqual(['a']);
  });
});
