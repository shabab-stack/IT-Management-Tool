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

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-AUTH-16 | FR-AUTH-05 | Lock records a LOCKED auth event + audit entry on the 5th failed attempt | Integration | ✅ |
| TC-AUTH-17 | FR-AUTH-02 | Reusing a rotated refresh token revokes the whole family (theft protection) | Integration | ✅ |
| TC-AUTH-18 | FR-AUTH-01 | Set-password from a valid token → login works; expired token & short password rejected | Integration | ✅ |
| TC-AUTH-19 | FR-AUTH-01 | `forgot-password` returns 200 for known **and** unknown email (no enumeration) | Integration | ✅ |
| TC-AUTH-20 | FR-AUTH-03 | Deactivating a user revokes their active refresh tokens + marks inactive; cannot self-deactivate | Integration | ✅ |
| TC-AUTH-21 | FR-AUTH-03 | `authorize()` permission matrix unit test (all roles × perms, AND-semantics, unknown role) | Unit | ✅ |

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
| TC-EMP-07 | FR-EMP-01/05 | `?offboarded=true` lists only soft-deleted employees; default list excludes them | Integration | ✅ |
| TC-EMP-08 | FR-EMP-02 | Profile aggregates assigned assets & tools | Integration | 🟡 |
| TC-EMP-09 | FR-EMP-06 | Activity history spans tickets/assets/access, time-ordered | Integration | 🟡 |

> **Offboard returns devices:** soft-deleting an employee also releases their
> non-retired assets back to the available pool (matches the Lifecycle offboard).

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
| TC-ASSET-10 | FR-ASSET-03 | RETIRED is terminal — assigning a retired asset is rejected (must restore first) | Integration | ✅ |
| TC-ASSET-11 | FR-ASSET-04 | `isWarrantyExpiringSoon()` 30-day window (boundary, lapsed, null, custom) | Unit | ✅ |

> **Gap fixed (FR-ASSET-03):** `assets/service.js` `assign()` now rejects a
> RETIRED asset (400) so RETIRED is terminal; TC-ASSET-10 is enabled and passing.
>
> **Note (TC-ASSET-02):** a duplicate serial currently surfaces as a raw 500
> (DB unique-violation) rather than a clean 4xx. Worth a validation layer later.

---

## Tickets  → FR-TKT-01..05

Implemented in `server/src/modules/tickets/__tests__/tickets.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-TKT-01 | FR-TKT-01 | Any role (incl. READ_ONLY) can create a ticket | Integration | ✅ |
| TC-TKT-03 | FR-TKT-03 | Status flow: RESOLVED sets `resolved_at`, CLOSED sets `closed_at`, full happy path | Integration | ✅ |
| TC-TKT-04 | FR-TKT-04 | Internal messages hidden from READ_ONLY/AUDITOR, shown to IT_ADMIN/IT_MANAGER | Integration | ✅ |
| TC-TKT-05 | FR-TKT-04 | `author_kind` stamped from poster role (READ_ONLY→EMPLOYEE, IT→IT) | Integration | ✅ |
| TC-TKT-06 | FR-AUTH-03 | Update blocked for AUDITOR/READ_ONLY (needs write) | Integration | ✅ |
| TC-TKT-07 | FR-TKT-03 | Illegal jump OPEN→CLOSED rejected; close allowed from PENDING/IN_PROGRESS | Integration | ✅ |
| TC-TKT-08 | FR-TKT-03 | Reopen: CLOSED→OPEN allowed; CLOSED→PENDING rejected (must reopen first) | Integration | ✅ |
| TC-TKT-09 | FR-TKT-03 | Status machine `canTransition()` legal/illegal/reopen rules | Unit | ✅ |
| TC-TKT-11 | FR-TKT-04 | Admin list `unread` = employee msgs newer than IT's last reply ("N new" badge) | Integration | ✅ |
| TC-TKT-13 | FR-TKT-05 | Critical ticket triggers email + Slack alert (mocked) | Integration | 🟡 (needs alert) |

> **Note:** the SLA-deadline / breach feature (formerly FR-TKT-06) was removed —
> tickets no longer carry an SLA window or breach indicator.

> **Behaviour notes:** a ticket can be closed directly from PENDING/IN_PROGRESS (no
> "illegal transition" error); a CLOSED ticket is reopened by setting it back to
> OPEN and then displays as **REOPENED** (UI label derived from `closed_at`; the
> stored status stays OPEN — no schema change). Conversation threads live-poll
> every 10s; the admin "new" badge clears when the ticket is opened.

---

## Tools & Subscriptions  → FR-TOOL-01..05

Implemented in `server/src/modules/tools/__tests__/tools.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-TOOL-01 | FR-TOOL-01 | Catalogue create + list | Integration | ✅ |
| TC-TOOL-02 | FR-TOOL-03 | Assign user → used count + members; revoke sets `revoked_at` | Integration | ✅ |
| TC-TOOL-03 | FR-TOOL-03 | Seat limit enforced; re-activating an existing member allowed at capacity | Integration | ✅ |
| TC-TOOL-04 | FR-TOOL-05 | Deprecate marks `is_deprecated` and revokes all active assignments | Integration | ✅ |
| TC-TOOL-05 | FR-AUTH-03 | Create blocked for AUDITOR/READ_ONLY; delete blocked for AUDITOR, allowed for IT_MANAGER | Integration | ✅ |
| TC-TOOL-06 | FR-TOOL-02 | `renewalRemindersDue()` fires at 60/30/7 days, silent otherwise, date-only | Unit | ✅ |
| TC-TOOL-07 | FR-TOOL-04 | Monthly spend total (covered via dashboard TC-DASH-01) | Integration | ✅ |

> **Bug found & fixed (migration `009_tool_billing.sql`):** the tools service
> writes `admin_email` and `billing_cycle`, but no migration created them — so
> create/update returned 500 in every environment. Additive migration adds them.
>
> **Note (FR-TOOL-01):** the spec says "tool name unique" but the schema has no
> unique constraint on `tools.name`; uniqueness is not enforced.

---

## M365 / Access Management  → FR-M365-01..04

Implemented in `server/src/modules/m365/__tests__/m365.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-M365-01 | FR-M365-01 | Assign/list/revoke license per employee | Integration | ✅ |
| TC-M365-02 | FR-M365-02 | Group + shared-mailbox membership; member count; re-add reactivates | Integration | ✅ |
| TC-M365-03 | FR-M365-04 | Access review records APPROVED/FLAGGED with reviewer + timestamp | Integration | ✅ |
| TC-M365-04 | FR-AUTH-03 | License assignment blocked for AUDITOR/READ_ONLY; AUDITOR can read | Integration | ✅ |
| TC-M365-05 | FR-M365-03 | Risk score computed per documented formula | Unit | 🟡 |

> **Note (FR-M365-03):** the risk score is currently a client-supplied value
> stored as-is (`createReview` just inserts `risk_score`). No server-side formula
> exists yet — TC-M365-05 stays planned until the formula has an owner.

---

## Lifecycle  → FR-LC-01..04

Implemented in `server/src/modules/lifecycle/__tests__/lifecycle.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-LC-01 | FR-LC-01 | Onboarding assigns assets + tools and logs STARTED/COMPLETE events | Integration | ✅ |
| TC-LC-02 | FR-LC-02 | Offboarding revokes tools + licenses, unassigns assets, soft-deletes employee, logs events | Integration | ✅ |
| TC-LC-03 | FR-LC-03 | Lifecycle events are recorded and readable via the API | Integration | ✅ |
| TC-LC-04 | FR-AUTH-03 | Onboard blocked for AUDITOR/READ_ONLY (needs write) | Integration | ✅ |
| TC-LC-05 | FR-LC-03 | `lifecycle_events` is append-only — UPDATE/DELETE rejected at DB level | Integration | ✅ |

---

## Dashboard & Reporting  → FR-DASH-01..03

Implemented in `server/src/modules/dashboard/__tests__/dashboard.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-DASH-01 | FR-DASH-01 | KPI counts match underlying data (employees/assets/tickets/spend/licenses) | Integration | ✅ |
| TC-DASH-02 | FR-DASH-03 | CSV export returns header + rows + attachment headers; unknown module → 400 | Integration | ✅ |
| TC-DASH-03 | FR-AUTH-03 | Dashboard needs only `read` — READ_ONLY allowed; unauthenticated 401 | Integration | ✅ |
| TC-DASH-04 | FR-DASH-02 | Drill-down totals reconcile with the KPI count | Integration | 🟡 |

---

## Audit & Compliance  → FR-AUDIT-01..03

Implemented in `server/src/modules/audit/__tests__/audit.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-AUDIT-01 | FR-AUDIT-02 | Query logs newest-first with actor joined; filter by entity/action/actor; limit pagination | Integration | ✅ |
| TC-AUDIT-02 | FR-AUTH-03 | `audit` permission: IT_ADMIN/IT_MANAGER/AUDITOR allowed, READ_ONLY blocked, unauth 401 | Integration | ✅ |
| TC-AUDIT-03 | FR-AUDIT-01 | Mutations write an audit row (actor, action, entity, IP) | Integration | ✅ (auth path via TC-AUTH-10) |
| TC-AUDIT-04 | FR-AUDIT-03 | Audit logs immutable: UPDATE/DELETE rejected at DB level | Integration | ✅ |
| TC-AUDIT-05 | FR-AUDIT-01 | Secrets (password hashes, tokens) redacted in before/after | Integration | 🟡 |

---

<<<<<<< HEAD
## End-to-End lifecycle  → covers FR-LC-01/02 + cross-module

Implemented in `server/src/modules/lifecycle/__tests__/lifecycle.e2e.test.js`.
Full walkthrough and run instructions: [E2E-LIFECYCLE.md](E2E-LIFECYCLE.md).

| ID | FR | Title | Precondition → Steps → Expected | Type | Status |
|----|----|-------|---------------------------------|------|--------|
| TC-E2E-01 | FR-LC-01/02, FR-ASSET, FR-TOOL, FR-M365, FR-TKT, FR-AUDIT, FR-DASH | Full employee lifecycle | Fresh DB → onboard employee (asset + tool + M365 license + security group + shared mailbox) → raise & resolve a ticket → check KPIs/exports → offboard → assert asset returned, tool/license revoked, group + mailbox membership cleared, employee `OFFBOARDED`, all lifecycle events + audit rows present, KPIs/exports updated | Integration / E2E | ✅ |
=======
## Equipment Requests  → FR-EMP / lifecycle

Implemented in `server/src/modules/equipment-requests/__tests__/equipment-requests.integration.test.js`.

| ID | FR | Title | Type | Status |
|----|----|-------|------|--------|
| TC-EQR-01 | — | IT posts a message on a request and reads the thread (`author_kind=IT`) | Integration | ✅ |
| TC-EQR-02 | — | Empty message rejected (400); messages on a missing request → 404 | Integration | ✅ |
| TC-EQR-03 | FR-AUTH-03 | Posting blocked for AUDITOR/READ_ONLY (needs write); unauthenticated 401 | Integration | ✅ |

> **Conversation thread:** employees and IT can message each other on a request.
> Admin view (Equipment Requests detail modal) and employee view (My Requests →
> Messages) share the `MessageThread` component (live-polls every 10s). Employee
> replies go through `/me/requests/:id/messages` with an ownership check; the
> thread is stored in `equipment_request_messages` (migration 014).
>>>>>>> b1545bf8a243d9d9aa8764224719facafe290754

---

## Coverage summary

| Module | Cases | Automated | Planned |
|--------|------:|----------:|--------:|
| Auth & Access | 21 | 21 | 0 |
| Employees | 9 | 7 | 2 |
| Assets | 11 | 11 | 0 |
| Tickets | 10 | 9 | 1 |
| Tools | 7 | 7 | 0 |
| M365 | 5 | 4 | 1 |
| Lifecycle | 5 | 5 | 0 |
| Dashboard | 4 | 3 | 1 |
| Audit | 5 | 4 | 1 |
<<<<<<< HEAD
| End-to-End | 1 | 1 | 0 |
| **Total** | **78** | **66** | **12** |

> Test count by `npm run test:local`: **154 passing, 0 skipped** across 15 suites —
> 10 integration suites (incl. the end-to-end lifecycle flow, TC-E2E-01) + 5 unit
> suites (RBAC matrix, SLA, ticket status machine, warranty window, renewal
> reminders). Catalog cases often map to several assertions / `describe.each` rows.
=======
| Equipment Requests | 3 | 3 | 0 |
| **Total** | **80** | **74** | **6** |

> Test count: **156 passing, 0 skipped** across 14 server suites — 10 integration
> + 4 unit (RBAC matrix, ticket status machine, warranty window, renewal
> reminders). Catalog cases often map to several assertions / `describe.each` rows.
>
> **Running the suite:** `npm run test:int` (spins up a disposable Postgres via
> Docker), or `npm run test:local` (runs against a local `it_management_test`
> Postgres as your OS superuser — no Docker needed).
>
> **Client/UI tests:** a Vitest + React Testing Library layer covers shared UI
> primitives (see "Client tests" below); most page-level UI is still uncovered.
>>>>>>> b1545bf8a243d9d9aa8764224719facafe290754
>
> Remaining planned cases all require **building the underlying feature first**:
> the critical-ticket alert job (FR-TKT-05), the M365 risk-score
> formula (FR-M365-03 — "needs an owner"), KPI drill-down endpoints (FR-DASH-02),
> and the redaction of secrets in audit before/after (FR-AUDIT-01), plus a few
> auth edge cases (invite/reset flows, token-family revocation).

## Client tests (Vitest + React Testing Library)

The frontend has its own test runner (separate from the server's Jest suite):
`cd client && npm test` (or `npm run test:watch`). Config lives in `vite.config.js`
(`test` block, jsdom env) with matchers from `src/test/setup.js`.

| ID | Component | What it checks | Status |
|----|-----------|----------------|--------|
| TC-UI-01 | `Badge` | Renders the value (underscores spaced); maps AVAILABLE→green, REOPENED→amber, CLOSED→gray; unknown→gray | ✅ |
| TC-UI-02 | `ConfirmProvider` / `useConfirm` | Shows the dialog, resolves **true** on confirm and **false** on cancel, and closes after | ✅ |

> Current client count: **2 files, 5 tests passing.** This is a starter layer
> covering shared UI primitives. Page-level components (Employees/Assets/Tickets
> pages, dashboard widgets, filters) are **not yet covered** — they need the API
> modules mocked and a router/provider wrapper; that's the next expansion.

## Bugs & gaps found by this suite

| # | Severity | Where | Status |
|---|----------|-------|--------|
| 1 | High | Migrations 002/003 hard-coded `GRANT ... TO murzilli` → fresh migrate fails everywhere (incl. prod `itadmin`) | ✅ Fixed (portability guard) |
| 2 | High | `employees/service.js` uses `first_name`/`last_name`/`job_title`/`start_date` columns that no migration created → employees module 500s | ✅ Fixed (migration 008) |
| 3 | High | `tools/service.js` writes `admin_email`/`billing_cycle` columns that no migration created → tool create/update 500s | ✅ Fixed (migration 009) |
| 4 | Medium | FR-ASSET-03: RETIRED not terminal — `assign` ignored status | ✅ Fixed (guard in `assign`) |
| 5 | Medium | FR-TKT-03: ticket status transitions not validated — `update` accepted any status (e.g. OPEN→CLOSED, reopening CLOSED) | ✅ Fixed (status machine in `tickets/status.js` + guard) |
| 6 | Medium | FR-LC-03 / FR-AUDIT-03: `lifecycle_events` and `audit_logs` "immutable/append-only" only in comments — no DB rule/trigger | ✅ Fixed (migration 010 triggers) |
| 7 | Low | FR-TOOL-01: `tools.name` has no unique constraint despite "tool name unique" | 🟡 Noted |
| 8 | Low | FR-M365-03: access risk score is client-supplied, no server-side formula | 🟡 Noted |
| 9 | Low | Duplicate asset serial returns raw 500 instead of a clean 4xx | 🟡 Noted |
| 10 | High | FR-LC-02: `lifecycle.offboard()` never cleared `m365_group_members` — security-group & shared-mailbox access survived offboarding (found by TC-E2E-01) | ✅ Fixed (`removed_at` set on offboard) |
| 11 | High | FR-LC-02 / FR-AUTH: offboarding did not deactivate the employee's IT login (linked by email) — offboarded staff stayed active IT users | ✅ Fixed (deactivate login + revoke refresh tokens on offboard) |
| 12 | Medium | "IT Staff Users" page listed all login roles incl. READ_ONLY invited employees | ✅ Fixed (filter to IT_ADMIN/IT_MANAGER) |
