// FR-TKT-06: SLA deadlines by priority (hours). Pure, so it can be unit-tested
// and reused by both ticket creation and any future breach-checking job.
export const SLA_HOURS = { CRITICAL: 4, HIGH: 8, MEDIUM: 24, LOW: 72 };

const DEFAULT_HOURS = 24;

export function slaHoursFor(priority) {
  return SLA_HOURS[priority] ?? DEFAULT_HOURS;
}

export function slaDeadline(priority, from = Date.now()) {
  const base = from instanceof Date ? from.getTime() : from;
  return new Date(base + slaHoursFor(priority) * 60 * 60 * 1000);
}
