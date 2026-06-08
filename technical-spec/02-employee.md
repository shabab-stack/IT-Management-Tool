# Module 2 — Employee Management

**Covers:** FR-EMP-01..06 · **Build order:** right after Auth (most modules reference employees)

## What it does
Manages employee records that nearly every other module references — assets assigned to them, tickets reported by them, tools/M365 tracked per them, on/offboarding acting on them. Full CRUD with soft delete, CSV bulk import, and a per-employee activity history. Soft-deleted records retained 2 years for GDPR before purge.

## Key tables
- **employees** — `id` PK, `full_name`, `email` (unique), `department` (indexed), `macos_version`, `status` (ACTIVE | ONBOARDING | OFFBOARDING | ARCHIVED), `deleted_at` (NULL = active), `delete_purge_at` (deleted_at + 2yrs), timestamps.
- **employee_activity** — optional read-model/view joining tickets, asset_assignments, access_changes by `employee_id` (may be a view, not a table).

## Main endpoints
- `GET /employees` (all) → list, filters (dept, status), cursor pagination
- `GET /employees/:id` (all) → full profile incl. assigned assets, tools, M365
- `GET /employees/:id/history` (all) → chronological activity across modules
- `POST /employees` (IT_ADMIN, IT_MANAGER) → create
- `PUT /employees/:id` (IT_ADMIN, IT_MANAGER) → update
- `DELETE /employees/:id` (IT_ADMIN) → soft delete (sets `deleted_at`)
- `POST /employees/import` (IT_ADMIN, IT_MANAGER) → CSV → `{imported, skipped, errors[]}`

## Tricky logic
- **Soft delete ≠ GDPR erasure.** Normal delete sets `deleted_at` + schedules purge at +2yrs (retention). A GDPR right-to-erasure request must purge within 30 days and overrides the 2-year window — but audit entries about the employee stay (log the erasure itself).
- **Assets on delete:** can't soft-delete an employee who still holds assets without deciding their fate — either block deletion or auto-trigger offboarding to unassign. Silent orphaning is a bug.
- **CSV import is partial-success.** A bad row must not roll back the file. Validate per-row, import valid ones, return a per-row error report. Dedupe on email (update or skip — pick a policy) so the UNIQUE constraint doesn't 500 the batch.
- **'assets assigned' / 'tools assigned' are derived**, not stored columns — joins to asset_assignments / tool_assignments. Keep computed so they never drift.
- **Activity history spans modules** (tickets, asset logs, access_changes); include events for soft-deleted related rows; order strictly by timestamp across sources.
- **Default-exclude soft-deleted:** every list/lookup must filter `deleted_at IS NULL` unless explicitly asking for archived — easy to forget and leak deleted people into dropdowns.

## Dependencies
Depends on Auth (RBAC). Loosely coupled to Asset, Ticket, Tool, M365 via FKs. **Breaks:** asset assignment, ticket reporter selection, tool assignment, on/offboarding all need employees — high blast radius.
