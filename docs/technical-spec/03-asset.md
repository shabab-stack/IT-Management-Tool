# Module 3 — Asset Management

**Covers:** FR-ASSET-01..07 · **Build order:** after Employees

## What it does
Tracks physical IT assets through their lifecycle, records who they're assigned to, logs every reassignment for audit, and raises warranty-expiry alerts. CRUD, retire (not hard delete), CSV import, and a cost-by-location report.

## Key tables
- **assets** — `id` PK, `name`, `type`, `serial_number` (unique), `model`, `status` (AVAILABLE | ASSIGNED | REPAIR | RETIRED), `condition`, `location` (indexed for cost report), `owner_id` FK→employees (NULL when unassigned), `purchase_date`, `purchase_cost`, `warranty_expiry`, timestamps.
- **asset_assignments** (append-only audit) — `id` PK, `asset_id` FK, `employee_id` FK (NULL = returned to pool), `action` (ASSIGNED | UNASSIGNED | REPAIR | RETIRED), `actor_id` FK→users, `created_at`.

## Main endpoints
- `GET /assets` (all) → list, filters (status, type, location), pagination
- `GET /assets/:id` (all) → asset + current owner + assignment history
- `POST /assets` (IT_ADMIN, IT_MANAGER) → create
- `PUT /assets/:id` (IT_ADMIN, IT_MANAGER) → update
- `POST /assets/:id/assign` (IT_ADMIN, IT_MANAGER) → `{employee_id}` → updates asset + writes assignment row
- `POST /assets/:id/retire` (IT_ADMIN, IT_MANAGER) → status RETIRED (no hard delete)
- `POST /assets/import` (IT_ADMIN, IT_MANAGER) → CSV → `{imported, skipped, errors[]}`
- `GET /assets/reports/cost-by-location` (all) → sum(purchase_cost) grouped by location

## Tricky logic
- **Lifecycle transitions are constrained.** Valid: AVAILABLE→ASSIGNED, ASSIGNED→REPAIR, REPAIR→AVAILABLE, any→RETIRED. RETIRED is terminal. Reject invalid jumps with a clear error — don't silently set status.
- **Assign must be atomic with the audit row.** Update `owner_id` and insert `asset_assignments` in one transaction, or you get an assigned asset with no audit trail (breaks FR-ASSET-06).
- **Reassigning an ASSIGNED asset:** either require unassign first, or have assign implicitly unassign the previous owner AND write both UNASSIGNED + ASSIGNED rows. Pick one, be consistent.
- **Warranty alert is a scheduled job, not a request.** Daily cron finds `warranty_expiry` within 30 days, not already alerted; track 'alerted' state so it doesn't email daily.
- **Retire ≠ delete.** Retired assets stay for reporting/audit. Decide if they count in cost-by-location (likely yes, filterable).
- **CSV import:** `serial_number` UNIQUE — catch dupes (in-file and vs DB) per-row, don't crash the batch.

## Dependencies
Depends on Auth, Employees (owner_id), notification service (warranty alerts), Audit. **Breaks:** on/offboarding can't assign/return hardware; dashboard asset KPIs go stale.
