# Functional Requirements (FR)

Complete list of functional requirements, grouped by domain. The **Module** column maps each requirement to its one-pager in this folder.

---

## Authentication & Access Control → [01-auth.md](01-auth.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-AUTH-01 | IT staff login (email/password) | Staff accounts only |
| FR-AUTH-02 | JWT access (15 min) + refresh (7 days, HTTP-only cookies) | Access token in memory; refresh in HTTP-only cookie |
| FR-AUTH-03 | RBAC (IT_ADMIN, IT_MANAGER, AUDITOR, READ_ONLY) | Central permission map |
| FR-AUTH-04 | Log auth events (login / logout / refresh / failed) | Feeds audit log |
| FR-AUTH-05 | Lock account after 5 failed attempts + notify admin | Reset counter on next success |

## Employee Management → [02-employee.md](02-employee.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-EMP-01 | CRUD + soft delete employees | Soft delete sets `deleted_at` |
| FR-EMP-02 | Employee profile (name, email, dept, assets assigned, macOS, tools assigned, status) | Assigned assets/tools are derived |
| FR-EMP-03 | Employee CSV bulk import | Partial-success, per-row error report |
| FR-EMP-04 | Track SaaS tools + M365 licenses | Cross-references Tools & M365 modules |
| FR-EMP-05 | Soft delete retention (2 years, GDPR) | GDPR erasure overrides to 30 days |
| FR-EMP-06 | Full activity history (tickets, assets, access changes) | Spans multiple modules, ordered by timestamp |

## Asset Management → [03-asset.md](03-asset.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-ASSET-01 | CRUD + retire assets | Retire ≠ hard delete |
| FR-ASSET-02 | Asset details (name, type, serial, model, status, condition, location, owner, purchase info, warranty) | Serial is unique |
| FR-ASSET-03 | Asset lifecycle (Available → Assigned → Repair → Retired) | Transitions constrained; RETIRED terminal |
| FR-ASSET-04 | Warranty expiry alerts (30 days) | Scheduled job, dedup alerts |
| FR-ASSET-05 | CSV bulk import | Catch duplicate serials per-row |
| FR-ASSET-06 | Track reassignment events (audit log) | Assign atomic with audit row |
| FR-ASSET-07 | Asset cost by location report | sum(purchase_cost) grouped by location |

## Support Tickets → [04-tickets.md](04-tickets.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-TKT-01 | Create ticket (any user) | Even READ_ONLY staff |
| FR-TKT-02 | Ticket fields (title, desc, priority, category, reporter, assignee) | Reporter FK target TBD |
| FR-TKT-03 | Status flow (Open → In Progress → Pending → Resolved → Closed) | Validate transitions |
| FR-TKT-04 | Threaded messages (public + internal) | Internal stripped server-side for non-staff |
| FR-TKT-05 | Critical ticket alerts (email + Slack) | Fires on create + escalation; async |
| FR-TKT-06 | SLA tracking + breach alerts | Clock stops at RESOLVED; alert once |

## Tools & Subscriptions → [05-tools.md](05-tools.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-TOOL-01 | SaaS catalogue management | Tool name unique |
| FR-TOOL-02 | Renewal reminders (60 / 30 / 7 days) | Three separate fires, dedup |
| FR-TOOL-03 | Track tool-user assignments | Partial unique index on active rows |
| FR-TOOL-04 | Dashboard SaaS spend (monthly total) | Cost model (per-seat vs flat) TBD |
| FR-TOOL-05 | Mark tool deprecated → revoke access | Bulk cascade revocation |

## MS365 / Access Management → [06-m365.md](06-m365.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-M365-01 | Track M365 license per employee | E3 / E5 / Business Premium etc. |
| FR-M365-02 | Track groups + shared mailboxes | `access_grants` table |
| FR-M365-03 | Access risk score per employee | Formula needs an owner + versioning |
| FR-M365-04 | Periodic access review (approve / flag) | Scheduled; FLAGGED raises visibility |

## Lifecycle (Onboarding / Offboarding) → [07-lifecycle.md](07-lifecycle.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-LC-01 | Onboarding workflow (assets + tools) | Reuses Asset/Tools assign logic |
| FR-LC-02 | Offboarding (revoke access + unassign assets + archive) | Resilient; don't archive until access gone |
| FR-LC-03 | Immutable lifecycle events (append-only audit) | Enforced at DB level |
| FR-LC-04 | Phase 3: automated tool revocation APIs | External, async/retryable |

## Dashboard & Reporting → [08-dashboard.md](08-dashboard.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-DASH-01 | KPIs (employees, assets, tickets, spend, expiring licenses) | Cached in Redis, 60s TTL |
| FR-DASH-02 | Drill-down per KPI | Live (not cached); must reconcile with KPI counts |
| FR-DASH-03 | CSV export per module | Streamed; respects role/visibility |

## Audit & Compliance → [09-audit.md](09-audit.md)

| ID | Requirement | Notes |
|----|-------------|-------|
| FR-AUDIT-01 | Immutable audit logs (actor, action, entity, before/after, timestamp, IP) | Redact secrets in before/after |
| FR-AUDIT-02 | Query logs (filter by date, actor, entity, action) | Indexed; cursor pagination |
| FR-AUDIT-03 | Retain X+ years, non-deletable | Pick concrete X (e.g. 7); DB-enforced immutability |
