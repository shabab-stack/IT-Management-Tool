# Test Cases

The test-case catalog for the IT Management Tool, traceable to the functional
requirements in [../specific-requirement/Functional-Req.md](../specific-requirement/Functional-Req.md).
For the approach and how to run, see [TEST-STRATEGY.md](TEST-STRATEGY.md).

## Legend

- **Status:** ✅ Automated & passing · 🟡 Planned · 🔵 Manual-only
- **Type:** Integration (API+DB) · Unit · E2E · Manual
- **ID format:** `TC-<MODULE>-NN`, each mapped to one or more `FR-*` IDs.

Each case lists: **Precondition → Steps → Expected**. Automated cases name the
test file that implements them.

---

## Auth & Access Control  → covers FR-AUTH-01..05, FR-AUDIT-01

Implemented in `server/src/modules/auth/__tests__/auth.integration.test.js`.

| ID | FR | Title | Precondition → Steps → Expected | Type | Status |
|----|----|-------|---------------------------------|------|--------|
| TC-AUTH-01 | FR-AUTH-01/02 | Valid login issues token + refresh cookie | Active user exists → POST `/api/auth/login` with correct creds → 200, `accessToken` returned, HttpOnly `refreshToken` cookie set, one `refresh_tokens` row | Integration | ✅ |
| TC-AUTH-02 | FR-AUTH-01 | Login is case-insensitive on email | User `mixed@it.local` → login as `MIXED@IT.LOCAL` → 200 | Integration | ✅ |
| TC-AUTH-03 | FR-AUTH-01 | Wrong password rejected | User exists → login with bad password → 401, no token | Integration | ✅ |
| TC-AUTH-04 | FR-AUTH-05 | No user enumeration | No such user → login → 401 with the *same* `Invalid credentials` message as a wrong password | Integration | ✅ |
| TC-AUTH-05 | FR-AUTH-01 | Inactive user cannot log in | `is_active=false` user → login with correct password → 401 | Integration | ✅ |
| TC-AUTH-06 | FR-AUTH-05 | Lockout after 5 failures | User exists → 5 bad logins → `failed_attempts ≥ 5`, `locked_until` set; correct password now → 403 `Account locked` | Integration | ✅ |
| TC-AUTH-07 | FR-AUTH-05 | Counter resets on success | 2 bad logins then 1 good → `failed_attempts = 0` | Integration | ✅ |
| TC-AUTH-08 | FR-AUTH-02 | Refresh rotates & revokes old token | Logged in → POST `/api/auth/refresh` with cookie → 200 new token; replay old cookie → 401 | Integration | ✅ |
| TC-AUTH-09 | FR-AUTH-02 | Refresh without cookie rejected | No cookie → POST `/api/auth/refresh` → 401 | Integration | ✅ |
| TC-AUTH-10 | FR-AUTH-04/AUDIT-01 | Successful login is audited | Login succeeds → one `auth_events` LOGIN row **and** one immutable `audit_logs` row (`entity='auth'`) | Integration | ✅ |
| TC-AUTH-11 | FR-AUTH-04 | Failed login is audited | Bad login → one `auth_events` FAILED_LOGIN row | Integration | ✅ |
| TC-AUTH-12 | FR-AUTH-03 | Unauthenticated request blocked | No token → GET `/api/auth/users` → 401 | Integration | ✅ |
| TC-AUTH-13 | FR-AUTH-03 | Malformed token blocked | `Bearer not.a.jwt` → GET `/api/auth/users` → 401 | Integration | ✅ |
| TC-AUTH-14 | FR-AUTH-03 | RBAC matrix — `manage_users` route | GET `/api/auth/users` as each role → IT_ADMIN 200; IT_MANAGER/AUDITOR/READ_ONLY 403 | Integration | ✅ |
| TC-AUTH-15 | FR-AUTH-03 | RBAC matrix — `read` route | GET `/api/auth/it-staff` as each role → all 4 roles 200 | Integration | ✅ |

**Planned (auth):**

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-AUTH-16 | FR-AUTH-05 | Admin notified when an account locks | Integration | 🟡 |
| TC-AUTH-17 | FR-AUTH-02 | Reused/stolen refresh token revokes the whole family | Integration | 🟡 |
| TC-AUTH-18 | FR-AUTH-01 | Portal invite → set-password → login flow; expired token rejected | Integration | 🟡 |
| TC-AUTH-19 | FR-AUTH-01 | `forgot-password` always returns 200 (no enumeration) | Integration | 🟡 |
| TC-AUTH-20 | FR-AUTH-03 | Deactivating a user revokes their active refresh tokens; cannot self-deactivate | Integration | 🟡 |

---

## Employees  → FR-EMP-01..06

Implemented in `server/src/modules/employees/__tests__/employees.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-EMP-01 | FR-EMP-01 | Create/read/update employee happy path | Integration | ✅ |
| TC-EMP-02 | FR-EMP-01/05 | Soft delete sets `deleted_at` + status OFFBOARDED, hides from list, retains row | Integration | ✅ |
| TC-EMP-03 | FR-EMP-01 | List returns only non-deleted employees | Integration | ✅ |
| TC-EMP-04 | FR-EMP-03 | Bulk import: partial success with per-row error on duplicate email | Integration | ✅ |
| TC-EMP-05 | FR-EMP-01 | 404 for a missing employee | Integration | ✅ |
| TC-EMP-06 | FR-AUTH-03 | RBAC: create blocked for AUDITOR/READ_ONLY; read allowed for all; delete blocked for AUDITOR, allowed for IT_MANAGER | Integration | ✅ |
| TC-EMP-07 | FR-EMP-02 | Profile aggregates assigned assets & tools | Integration | 🟡 |
| TC-EMP-08 | FR-EMP-06 | Activity history spans tickets/assets/access, time-ordered | Integration | 🟡 |

> **Bug found & fixed (migration `008_employee_name_fields.sql`):** the employee
> service reads/writes `first_name`, `last_name`, `job_title`, `start_date` on the
> `employees` table, but no migration created them — so list/create/update all
> returned 500 in every environment. The integration tests surfaced this; an
> additive migration now creates the columns. See TEST-STRATEGY.md §10.

---

## Assets  → FR-ASSET-01..07

Implemented in `server/src/modules/assets/__tests__/assets.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-ASSET-01 | FR-ASSET-01 | Create defaults to AVAILABLE; read back; 404 for missing | Integration | ✅ |
| TC-ASSET-02 | FR-ASSET-02 | Unique serial enforced (duplicate rejected) | Integration | ✅ |
| TC-ASSET-03 | FR-ASSET-06 | Assign sets ASSIGNED + holder + opens assignment row; reassign closes the previous | Integration | ✅ |
| TC-ASSET-04 | FR-ASSET-03 | Unassign returns to AVAILABLE and clears holder | Integration | ✅ |
| TC-ASSET-05 | FR-ASSET-01/03 | Retire sets RETIRED + `retired_at`, closes active assignment, keeps the row | Integration | ✅ |
| TC-ASSET-06 | FR-ASSET-03 | Restore RETIRED→AVAILABLE; restore on non-retired → 400 | Integration | ✅ |
| TC-ASSET-07 | FR-ASSET-05 | Bulk import catches duplicate serials per-row | Integration | ✅ |
| TC-ASSET-08 | FR-ASSET-07 | Cost-by-location report sums `purchase_cost` per location | Integration | ✅ |
| TC-ASSET-09 | FR-AUTH-03 | RBAC: write blocked for AUDITOR/READ_ONLY; read allowed for all | Integration | ✅ |
| TC-ASSET-10 | FR-ASSET-03 | RETIRED is terminal — assigning a retired asset is rejected | Integration | ⏭️ skipped (gap, see below) |
| TC-ASSET-11 | FR-ASSET-04 | Warranty-expiry alert fires within 30 days, deduped | Unit | 🟡 |

> **Gap found (FR-ASSET-03 not enforced):** the spec says lifecycle transitions
> are constrained and RETIRED is terminal, but `assets/service.js` `assign()`
> never checks the current status — a RETIRED asset can be re-assigned without
> going through `restore`. TC-ASSET-10 encodes the intended behaviour and is
> `it.skip`-ped until the service guards transitions.
>
> **Note (TC-ASSET-02):** a duplicate serial currently surfaces as a raw 500
> (DB unique-violation) rather than a clean 4xx. Worth a validation layer later.

---

## Tickets  → FR-TKT-01..06

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-TKT-01 | FR-TKT-01 | Any role (incl. READ_ONLY) can create a ticket | Integration | 🟡 |
| TC-TKT-02 | FR-TKT-03 | Status flow Open→In Progress→Pending→Resolved→Closed allowed | Integration | 🟡 |
| TC-TKT-03 | FR-TKT-03 | Invalid status jump rejected | Integration | 🟡 |
| TC-TKT-04 | FR-TKT-04 | Internal messages stripped for non-staff requesters | Integration | 🟡 |
| TC-TKT-05 | FR-TKT-06 | SLA deadline set on create; clock stops at RESOLVED | Unit | 🟡 |
| TC-TKT-06 | FR-TKT-06 | SLA breach alert fires once | Integration | 🟡 |
| TC-TKT-07 | FR-TKT-05 | Critical ticket triggers email + Slack alert (mocked) | Integration | 🟡 |

---

## Tools & Subscriptions  → FR-TOOL-01..05

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-TOOL-01 | FR-TOOL-01 | Catalogue CRUD; tool name unique | Integration | 🟡 |
| TC-TOOL-02 | FR-TOOL-03 | Assign/revoke seats; active-row unique constraint holds | Integration | 🟡 |
| TC-TOOL-03 | FR-TOOL-05 | Marking a tool deprecated cascades access revocation | Integration | 🟡 |
| TC-TOOL-04 | FR-TOOL-04 | Monthly spend total computed correctly | Unit | 🟡 |
| TC-TOOL-05 | FR-TOOL-02 | Renewal reminders fire at 60/30/7 days, deduped | Unit | 🟡 |

---

## M365 / Access Management  → FR-M365-01..04

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-M365-01 | FR-M365-01 | Track license per employee (assign/revoke) | Integration | 🟡 |
| TC-M365-02 | FR-M365-02 | Track group & shared-mailbox membership | Integration | 🟡 |
| TC-M365-03 | FR-M365-03 | Risk score computed per documented formula | Unit | 🟡 |
| TC-M365-04 | FR-M365-04 | Access review APPROVED/FLAGGED recorded; FLAGGED raises visibility | Integration | 🟡 |

---

## Lifecycle  → FR-LC-01..04

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-LC-01 | FR-LC-01 | Onboarding assigns assets + tools and logs an event | Integration | 🟡 |
| TC-LC-02 | FR-LC-02 | Offboarding revokes access + unassigns assets before archive | Integration | 🟡 |
| TC-LC-03 | FR-LC-02 | Offboarding is resilient: archive blocked until access removed | Integration | 🟡 |
| TC-LC-04 | FR-LC-03 | `lifecycle_events` is append-only (UPDATE/DELETE rejected) | Integration | 🟡 |

---

## Dashboard & Reporting  → FR-DASH-01..03

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-DASH-01 | FR-DASH-01 | KPI counts match underlying data | Integration | 🟡 |
| TC-DASH-02 | FR-DASH-02 | Drill-down totals reconcile with the KPI count | Integration | 🟡 |
| TC-DASH-03 | FR-DASH-03 | CSV export respects role/visibility (no internal data leaks) | Integration | 🟡 |

---

## Audit & Compliance  → FR-AUDIT-01..03

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-AUDIT-01 | FR-AUDIT-01 | Every create/update/delete writes an audit row (actor, action, entity, before/after, IP) | Integration | 🟡 (auth path ✅ via TC-AUTH-10) |
| TC-AUDIT-02 | FR-AUDIT-01 | Secrets (password hashes, tokens) redacted in before/after | Integration | 🟡 |
| TC-AUDIT-03 | FR-AUDIT-02 | Query/filter logs by date, actor, entity, action | Integration | 🟡 |
| TC-AUDIT-04 | FR-AUDIT-03 | Audit logs are immutable: UPDATE/DELETE rejected | Integration | 🟡 |

---

## Coverage summary

| Module | Cases | Automated | Planned / skipped |
|--------|------:|----------:|--------:|
| Auth & Access | 20 | 15 | 5 |
| Employees | 8 | 6 | 2 |
| Assets | 11 | 9 | 2 (1 skipped gap) |
| Tickets | 7 | 0 | 7 |
| Tools | 5 | 0 | 5 |
| M365 | 4 | 0 | 4 |
| Lifecycle | 4 | 0 | 4 |
| Dashboard | 3 | 0 | 3 |
| Audit | 4 | 0 (1 partial) | 4 |
| **Total** | **66** | **30** | **36** |

> Test count by `npm test`: **52 passing, 1 skipped** across 3 suites (some
> catalog cases map to several assertions/`describe.each` rows).

## Bugs & gaps found by this suite

| # | Severity | Where | Status |
|---|----------|-------|--------|
| 1 | High | Migrations 002/003 hard-coded `GRANT ... TO murzilli` → fresh migrate fails everywhere (incl. prod `itadmin`) | ✅ Fixed (portability guard) |
| 2 | High | `employees/service.js` uses `first_name`/`last_name`/`job_title`/`start_date` columns that no migration created → employees module 500s | ✅ Fixed (migration 008) |
| 3 | Medium | FR-ASSET-03 lifecycle constraints not enforced (RETIRED not terminal; `assign` ignores status) | ⏭️ Documented, test skipped |
| 4 | Low | Duplicate asset serial returns raw 500 instead of a clean 4xx | 🟡 Noted |
