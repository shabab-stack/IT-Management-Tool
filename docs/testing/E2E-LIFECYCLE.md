# End-to-End Employee Lifecycle Test

A single automated test that walks one employee through the **entire** lifecycle
the way an IT operator would drive it through the API, and asserts the side
effects at every stage. This is the "does the whole system hang together?"
test, as opposed to the per-module integration tests in
[TEST-CASES.md](TEST-CASES.md).

- **Test file:** `server/src/modules/lifecycle/__tests__/lifecycle.e2e.test.js`
- **Type:** Integration / E2E (real Express app in-process + real Postgres)
- **Catalog ID:** `TC-E2E-01`
- **Traceability:** FR-LC-01/02, FR-ASSET, FR-TOOL, FR-M365-01/02, FR-TKT, FR-AUDIT, FR-DASH

---

## 1. Why this test exists

The per-module suites prove each module works in isolation. They do **not** prove
that offboarding actually unwinds everything onboarding set up, or that an action
in one module shows up correctly in the dashboard and audit log. This test closes
that gap by following one employee (`Dana Rivera`) from hire to exit and checking
the cross-module consequences.

It was also the test that surfaced **Bug #7** (see §5): offboarding never removed
M365 group / shared-mailbox memberships.

## 2. What it covers, stage by stage

The test is one `it(...)` block so the stages share state, exactly like reality.

### Stage 1 — Onboard  (FR-LC-01, FR-ASSET, FR-TOOL, FR-M365)
1. `POST /api/employees` — create the employee record → expects `status = ACTIVE`.
2. `POST /api/assets` — create a laptop.
3. `POST /api/tools` — create a SaaS tool with 5 seats.
4. `POST /api/lifecycle/onboard` with `asset_ids` + `tool_ids` — assigns the asset
   and a tool seat inside one transaction and writes `ONBOARDING_*` events.
5. `POST /api/m365/licenses` — grant an E5 license.
6. `POST /api/m365/groups` ×2 — create a security **GROUP** and a **SHARED_MAILBOX**.
7. `POST /api/m365/groups/:id/members` ×2 — add the employee to both.

**Asserted:** asset is `ASSIGNED` to the employee; an active `tool_assignments`
row exists; the license is active; the employee appears in both group member lists.

### Stage 2 — Operate  (FR-TKT)
8. `POST /api/tickets` — employee raises a HIGH-priority hardware ticket (`reporter_id`
   = employee) → expects `status = OPEN`.
9. `PATCH /api/tickets/:id` → `IN_PROGRESS`.
10. `PATCH /api/tickets/:id` → `RESOLVED` → expects `resolved_at` set.

This also exercises the FR-TKT-03 status machine (`OPEN → IN_PROGRESS → RESOLVED`).

### Stage 3 — Reporting while active  (FR-DASH)
11. `GET /api/dashboard/kpis` → `active_employees = 1`, `active_assets = 1`,
    `active_licenses = 1`, `open_tickets = 0` (the ticket is resolved).
12. `GET /api/dashboard/export/employees` and `/export/assets` → CSV contains the
    employee email and asset name.

### Stage 4 — Offboard, and confirm everything is revoked  (FR-LC-02)
13. `POST /api/lifecycle/offboard`, then assert:

| Resource | Expected after offboard |
|----------|-------------------------|
| Asset | back to `AVAILABLE`, `assigned_to = NULL` |
| Tool access | no active `tool_assignments` row (`revoked_at` set) |
| M365 license | no active license (`revoked_at` set) |
| Security group membership | employee **not** in the group |
| Shared-mailbox permission | employee **not** in the mailbox |
| Employee | `status = OFFBOARDED`, `deleted_at` set |
| Lifecycle events | `ONBOARDING_STARTED/COMPLETE` + `OFFBOARDING_STARTED/COMPLETE` all present; onboarding event payload still lists the assigned asset/tool IDs |

### Stage 5 — Audit  (FR-AUDIT)
14. `GET /api/audit` → asserts `audit_logs` rows exist for the important mutations:
    `employee:CREATE`, `asset:CREATE`, `tool:CREATE`, `lifecycle:CREATE` (onboard
    **and** offboard, ≥2), `license:CREATE`, `group:CREATE`, `group:MEMBERS`,
    `ticket:CREATE`, `ticket:UPDATE`. These are produced automatically by the
    `auditTrail` middleware on every successful mutating request.

### Stage 6 — Reporting after offboard  (FR-DASH)
15. KPIs now read `active_employees = 0`, `active_licenses = 0`, `active_assets = 1`
    (the laptop returns to inventory). The employee CSV export no longer contains
    the offboarded employee (excluded because soft-deleted).

## 3. How to run it

Docker is not required. The suite has a `test:local` script that targets a local
`it_management_test` Postgres (created automatically) as your OS user:

```bash
cd server

# just this end-to-end test:
npm run test:local -- src/modules/lifecycle/__tests__/lifecycle.e2e.test.js

# the whole server suite (includes this test):
npm run test:local
```

When Docker is available you can instead use the fully disposable DB on port 5434:

```bash
cd server && npm run test:int
```

> The test uses no real SMTP, so onboarding's assignment email is logged to the
> console instead of sent — that console output is expected, not an error.

## 4. Expected result

```
Test Suites: 1 passed, 1 total
Tests:       1 passed, 1 total
```

As part of the full suite (last run 2026-06-17): **154 passed, 15 suites.**

## 5. Bugs found and fixed via this flow

While building and running this test, three defects in the offboarding/staff path
were found and fixed (all in the running copy on the `Develop` branch):

1. **Bug #10 — M365 group & shared-mailbox access survived offboarding.**
   `lifecycle.offboard()` revoked tools, licenses and assets but never touched
   `m365_group_members`, so an offboarded person kept group membership and
   shared-mailbox permissions. **Fix:** offboard now sets `removed_at = NOW()` on
   the employee's group memberships. (`server/src/modules/lifecycle/service.js`)

2. **Offboarded staff kept an active login.** There is no FK between `users`
   (logins) and `employees`; they are linked only by email. Offboarding an
   employee did not deactivate their IT login, so e.g. "Berry Green" stayed an
   *active IT Manager* after leaving. **Fix:** offboard now deactivates the
   matching `users` row (matched by email) and revokes its refresh tokens.
   (Pre-existing stale logins were corrected directly in the dev DB.)

3. **"IT Staff Users" page listed non-IT logins.** The page rendered every login
   role, including `READ_ONLY` employees invited to the portal. **Fix:** it now
   filters to `IT_ADMIN` + `IT_MANAGER`, and the Add/Edit role dropdown is limited
   to those. (`client/src/pages/users/UsersPage.jsx`)

## 6. Known design note (not a bug)

The asset/tool assignment that happens **inside** `POST /lifecycle/onboard` is done
in-transaction by the service, not via the HTTP `PATCH /assets/:id/assign` route.
Because the `auditTrail` middleware only audits HTTP requests, there is **no
discrete `asset:ASSIGN` audit row** for onboarding. The assignment is still fully
traceable through:
- the `lifecycle:CREATE` audit row for the onboard call, and
- the `ONBOARDING_STARTED` lifecycle event, whose payload records the assigned
  `asset_ids` / `tool_ids`.

The test asserts that payload, so this trail is covered. If a discrete
`asset:ASSIGN` audit entry is ever required, onboarding would need to log it
explicitly inside the service.

## 7. Environment notes for maintainers

- Tests run against a **separate** `it_management_test` database (auto-created by
  `pretest:local`) — they never touch any dev/real data.
- `test:local` uses your local Postgres on `localhost:5432` as your OS user. The
  schema is applied by the project's own migrations (`globalSetup` → `migrate.js`)
  before the run, so the test DB always matches this repo's migrations. If you
  ever switch between branches whose migrations differ, drop and recreate the test
  DB (`dropdb it_management_test && createdb it_management_test`) so a stale schema
  doesn't leak across runs.
