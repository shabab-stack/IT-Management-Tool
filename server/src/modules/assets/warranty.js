import { daysUntil } from '../../lib/dates.js';

// FR-ASSET-04: warranty-expiry alerting rule. Pure and date-only so it can be
// unit-tested and dropped into the scheduled alert job without rework.
export const WARRANTY_WINDOW_DAYS = 30;

/** True when the warranty ends within `windowDays` from `asOf` and hasn't lapsed. */
export function isWarrantyExpiringSoon(warrantyExpiresAt, asOf = new Date(), windowDays = WARRANTY_WINDOW_DAYS) {
  if (!warrantyExpiresAt) return false;
  const days = daysUntil(warrantyExpiresAt, asOf);
  return days >= 0 && days <= windowDays;
}

/** Subset of `assets` whose warranty is expiring soon (expects `warranty_expires_at`). */
export function assetsWithExpiringWarranty(assets, asOf = new Date(), windowDays = WARRANTY_WINDOW_DAYS) {
  return assets.filter((a) => isWarrantyExpiringSoon(a.warranty_expires_at, asOf, windowDays));
}
