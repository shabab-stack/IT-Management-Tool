# Module 7 — Lifecycle (Onboarding / Offboarding)

**Covers:** FR-LC-01..04 · **Build order:** LAST among feature modules (it coordinates Asset, Tools, M365, Employees)

## What it does
Orchestrates onboarding (assign assets + tools) and offboarding (revoke all access, unassign all assets, archive the employee) as guided workflows. Every step is recorded as an immutable, append-only lifecycle event. Phase 3 adds automated tool-revocation APIs. It's a coordinator — it calls into other modules rather than owning their data.

## Key tables
- **lifecycle_workflows** — `id` PK, `employee_id` FK, `type` (ONBOARDING | OFFBOARDING), `status` (IN_PROGRESS | COMPLETED | CANCELLED), `started_by` FK→users, `started_at`, `completed_at`.
- **lifecycle_events** (append-only) — `id` PK, `workflow_id` FK, `step` (e.g. ASSIGN_LAPTOP, REVOKE_M365), `detail` JSONB (ids, before/after), `actor_id` FK→users, `created_at`. **No update/delete allowed.**

## Main endpoints
- `POST /lifecycle/onboarding` (IT_ADMIN, IT_MANAGER) → `{employee_id, assets[], tools[]}` → workflow
- `POST /lifecycle/offboarding` (IT_ADMIN, IT_MANAGER) → `{employee_id}` → workflow (revoke + unassign + archive)
- `GET /lifecycle/:workflowId` (all) → workflow + ordered events
- `POST /lifecycle/:workflowId/steps` (IT_ADMIN, IT_MANAGER) → append an event
- `POST /lifecycle/revoke-tool` (IT_ADMIN, Phase 3) → external revocation result

## Tricky logic
- **Offboarding is multi-module and must be resilient.** Unassign every asset, revoke every tool assignment, revoke M365 license + grants, set employee ARCHIVED. If one external revocation fails: mark the step failed, keep workflow IN_PROGRESS, make the failure visible. **Don't archive until access is actually gone.**
- **lifecycle_events are append-only and immutable** — no UPDATE/DELETE, enforced at the DB level (revoke grants or triggers). Compliance requirement (FR-LC-03 + ISO 27001).
- **Offboarding must be idempotent.** Running it twice must not error or double-revoke; re-running reconciles (revokes whatever is still active) and records that the rest was already done.
- **Phase-3 revocation APIs are external** — slow/failure-prone. Make them async/retryable. Until Phase 3, revocation is a logged manual step, not auto-executed.
- **Reuse Asset/Tools assign logic** — don't reimplement assignment; call those modules so audit rows + constraints stay consistent.
- **Archived ≠ deleted.** Offboarding archives (status=ARCHIVED); the 2-year retention / GDPR purge stays the Employee module's job.

## Dependencies
Depends on Asset, Tools, M365, Employees (coordinates all), Auth, Audit, notification service. **Breaks:** no structured on/offboarding; access may linger after departure (security risk).
