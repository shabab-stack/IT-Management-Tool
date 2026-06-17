// FR-TKT-03: ticket status machine. Pure, so the legal-transition rules can be
// unit-tested in isolation and reused by the service guard.
//
// Flow: OPEN → IN_PROGRESS → PENDING → RESOLVED → CLOSED, with sensible back-steps
// (e.g. PENDING → IN_PROGRESS, RESOLVED → IN_PROGRESS to reopen). A ticket being
// actively worked (IN_PROGRESS/PENDING) or resolved can be closed directly. A CLOSED
// ticket can only be REOPENED back to OPEN (the conventional reopen target); a
// brand-new OPEN ticket must be triaged before it can be closed.
export const TRANSITIONS = {
  OPEN:        ['IN_PROGRESS', 'PENDING', 'RESOLVED'],
  IN_PROGRESS: ['PENDING', 'RESOLVED', 'OPEN', 'CLOSED'],
  PENDING:     ['IN_PROGRESS', 'RESOLVED', 'OPEN', 'CLOSED'],
  RESOLVED:    ['CLOSED', 'IN_PROGRESS'],
  CLOSED:      ['OPEN'],   // reopen
};

/** True if moving from `from` to `to` is allowed (a no-op same-status move is allowed). */
export function canTransition(from, to) {
  if (from === to) return true;
  return (TRANSITIONS[from] ?? []).includes(to);
}
