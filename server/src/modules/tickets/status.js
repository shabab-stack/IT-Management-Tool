// FR-TKT-03: ticket status machine. Pure, so the legal-transition rules can be
// unit-tested in isolation and reused by the service guard.
//
// Flow: OPEN → IN_PROGRESS → PENDING → RESOLVED → CLOSED, with sensible back-steps
// (e.g. PENDING → IN_PROGRESS, RESOLVED → IN_PROGRESS to reopen). CLOSED is terminal,
// and a ticket cannot jump straight from OPEN to CLOSED.
export const TRANSITIONS = {
  OPEN:        ['IN_PROGRESS', 'PENDING', 'RESOLVED'],
  IN_PROGRESS: ['PENDING', 'RESOLVED', 'OPEN'],
  PENDING:     ['IN_PROGRESS', 'RESOLVED', 'OPEN'],
  RESOLVED:    ['CLOSED', 'IN_PROGRESS'],
  CLOSED:      [],
};

/** True if moving from `from` to `to` is allowed (a no-op same-status move is allowed). */
export function canTransition(from, to) {
  if (from === to) return true;
  return (TRANSITIONS[from] ?? []).includes(to);
}
