# Module 5 — Tools & Subscriptions

**Covers:** FR-TOOL-01..05 · **Build order:** after Employees (shares assignment patterns with M365)

## What it does
Maintains the SaaS tool catalogue, tracks which employees are assigned to each tool, sends renewal reminders, surfaces monthly SaaS spend on the dashboard, and handles deprecating a tool (which revokes all access).

## Key tables
- **tools** — `id` PK, `name` (unique), `vendor`, `monthly_cost`, `billing_cycle` (MONTHLY | ANNUAL), `renewal_date` (drives reminders), `status` (ACTIVE | DEPRECATED), timestamps.
- **tool_assignments** — `id` PK, `tool_id` FK, `employee_id` FK, `assigned_at`, `revoked_at` (NULL = active). **UNIQUE(tool_id, employee_id) WHERE revoked_at IS NULL** (partial index).

## Main endpoints
- `GET /tools` (all) → catalogue list, filters (status), pagination
- `GET /tools/:id` (all) → tool + assigned employee count
- `POST /tools` (IT_ADMIN, IT_MANAGER) → create
- `PUT /tools/:id` (IT_ADMIN, IT_MANAGER) → update
- `POST /tools/:id/assign` (IT_ADMIN, IT_MANAGER) → `{employee_id}` → assignment row
- `DELETE /tools/:id/assign/:empId` (IT_ADMIN, IT_MANAGER) → revoke (sets revoked_at)
- `POST /tools/:id/deprecate` (IT_ADMIN) → status DEPRECATED + revoke ALL assignments
- `GET /tools/reports/spend` (all) → current monthly SaaS spend total

## Tricky logic
- **Spend calculation depends on the cost model — decide and document.** Per-seat: monthly spend = sum(`monthly_cost` × active assignment count), with ANNUAL tools divided by 12. Flat: sum flat costs, normalise annual. Getting this wrong makes the dashboard number meaningless (FR-TOOL-04 / FR-DASH-01).
- **Deprecate is a bulk cascade.** Setting DEPRECATED must revoke every active assignment in one transaction, ideally call the Phase-3 revocation API, and write an audit entry per revocation.
- **Renewal reminders fire at 60/30/7 days — three separate fires.** Daily job checks `renewal_date`, sends at each threshold **once**; track which thresholds already fired so it doesn't resend daily.
- **Re-assigning a revoked tool:** the partial unique index (active rows only) lets you re-add after revocation. Don't make the constraint span all rows or re-assignment breaks.
- **Deprecated tools** still count historically but are excluded from current spend and from assign dropdowns.

## Dependencies
Depends on Auth, Employees, notification service, Audit, and the Phase-3 revocation APIs (FR-LC-04). **Breaks:** dashboard spend KPI, renewal alerts, offboarding access revocation degrade.
