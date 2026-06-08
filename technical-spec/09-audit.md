# Module 9 — Audit & Compliance

**Covers:** FR-AUDIT-01..03 · **Build order:** early, alongside Auth (provide `writeAudit()` before other modules need it)

## What it does
Records an immutable audit log of every meaningful mutation across the system — who did what, to which entity, before/after values, when, and from which IP. Provides query/filtering for auditors and guarantees logs are retained for years and cannot be deleted or altered. The compliance backbone (ISO 27001, GDPR accountability).

## Key tables
- **audit_logs** (append-only) — `id` PK, `actor_id` FK→users (NULL for system jobs), `action` (CREATE | UPDATE | DELETE | ASSIGN | REVOKE | LOGIN …), `entity_type`, `entity_id`, `before` JSONB (NULL on create), `after` JSONB (NULL on delete), `ip_address`, `created_at` (NTP-synced). **No update/delete grants — enforce immutability in DB.**

## Main endpoints
- `GET /audit` (IT_ADMIN, AUDITOR) → logs, filters (date range, actor, entity_type, entity_id, action), pagination
- `GET /audit/:id` (IT_ADMIN, AUDITOR) → single entry with before/after diff
- `writeAudit()` (internal, all modules) → called inside write transactions; not a public mutation endpoint

## Tricky logic
- **Immutability enforced at the DB, not just the app.** Revoke UPDATE/DELETE for the app role, or use append-only / WORM storage. "We just don't expose an edit endpoint" is not sufficient for FR-AUDIT-03 / ISO 27001.
- **Audit writes in the same transaction as the change** they describe — else a crash can commit the change without the log (or vice-versa). Trade-off: couples audit availability to write availability; accept it for integrity.
- **before/after must redact secrets.** Never log `password_hash`, raw tokens, or PII beyond what's needed. Define a redaction list — a naive "dump the whole row" leaks credentials into permanent storage.
- **No delete endpoint, ever** — not even for admins. GDPR erasure of an employee does NOT delete audit rows; it logs the erasure as a new event. Retention X+ years (define X, e.g. 7); purge only beyond retention via a controlled, logged process.
- **Time sync matters** (ISO 27001) — timestamps from a synced server clock (NTP/UTC), never client-supplied. Store UTC.
- **Query performance:** logs grow huge — index on (entity_type, entity_id), (actor_id), (created_at); use cursor pagination.

## Dependencies
Depends on Auth (actor identity, IP). Every other module writes here. **Breaks:** if audit writes are transactional, a failing audit layer can block all mutations — must be highly available. Compliance reporting stops.
