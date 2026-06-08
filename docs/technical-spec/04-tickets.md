# Module 4 — Support Tickets

**Covers:** FR-TKT-01..06 · **Build order:** after Employees (notifications can be stubbed initially)

## What it does
Any user can raise a ticket; IT staff work it through a defined status flow with threaded public and internal messages. Sends critical-ticket alerts (email + Slack) and tracks SLA timers with breach alerts.

## Key tables
- **tickets** — `id` PK, `title`, `description`, `priority` (LOW | MEDIUM | HIGH | CRITICAL), `category`, `status` (OPEN | IN_PROGRESS | PENDING | RESOLVED | CLOSED), `reporter_id` FK, `assignee_id` FK→users (NULL until assigned), `sla_due_at` (computed from priority), `sla_breached`, `resolved_at`, `closed_at`, timestamps.
- **ticket_messages** — `id` PK, `ticket_id` FK, `author_id` FK→users, `body`, `is_internal` (true = staff-only), `created_at`.

## Main endpoints
- `GET /tickets` (all) → list, filters (status, priority, assignee), pagination
- `GET /tickets/:id` (all*) → ticket + messages (**internal stripped for non-staff**)
- `POST /tickets` (any authenticated user) → create
- `PATCH /tickets/:id/status` (IT_ADMIN, IT_MANAGER) → validated transition
- `PATCH /tickets/:id/assign` (IT_ADMIN, IT_MANAGER) → set assignee
- `POST /tickets/:id/messages` (all*) → add message (`is_internal=true` blocked for non-staff)

## Tricky logic
- **Internal messages must never leak.** `is_internal=true` visible only to IT staff. The GET endpoint strips them **server-side** — don't rely on the frontend. Non-staff must also be unable to SET `is_internal=true`.
- **Status flow is ordered:** OPEN→IN_PROGRESS→PENDING→RESOLVED→CLOSED. Decide allowed back-transitions (e.g. RESOLVED→IN_PROGRESS on reopen). CLOSED is terminal/near-terminal. Validate; reject illegal jumps.
- **SLA clock:** `sla_due_at` computed from priority at creation (e.g. CRITICAL=4h, HIGH=8h…). Clock stops at **RESOLVED**, not CLOSED. Background job sets `sla_breached` + alerts **once**, not repeatedly.
- **Critical alert** fires on creation if created CRITICAL, and on escalation to CRITICAL. Don't double-fire if already critical.
- **Reporter can be an employee or a staff user** — clarify the FK target. "Any user can create" means even READ_ONLY staff can raise tickets; allow it.
- **Alerts are async.** A down Slack webhook / email must not 500 the ticket create.

## Dependencies
Depends on Auth (RBAC + who is staff), Employees (reporter), notification service (email + Slack), Audit. **Breaks:** users can't report issues; ticket KPIs + SLA reporting stop.
