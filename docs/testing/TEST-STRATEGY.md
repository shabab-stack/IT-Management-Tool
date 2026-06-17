# Test Strategy

How we test the IT Management Tool, what we test, and how to run it. Read this
first; the concrete per-module cases live in [TEST-CASES.md](TEST-CASES.md), and
the full cross-module employee-lifecycle walkthrough is in
[E2E-LIFECYCLE.md](E2E-LIFECYCLE.md).

---

## 1. Goals & priorities

This is a security- and audit-focused internal platform (RBAC, JWT, immutable
audit trail, GDPR retention). Bugs that matter most here are **authorization
gaps, broken state transitions, and missing/incorrect audit records** — not
pixel-level UI issues. Our testing effort is weighted accordingly.

Priority order:

1. **API integration tests** — routes + middleware (auth, RBAC) + service + real
   DB, exercised end-to-end. This is where most value is, because the riskiest
   logic (the RBAC matrix, audit logging, status machines) only emerges when the
   layers run together.
2. **Service unit tests** — pure business rules with no/low DB coupling (warranty
   window, renewal reminders, M365 risk score, lockout counter, retention windows).
3. **Client tests** — React component + a thin end-to-end happy-path layer. Added
   after the API is covered.

## 2. The test pyramid for this repo

```
        ╱╲        E2E (Playwright)         — a few critical user journeys (later)
       ╱──╲       Client component (Vitest) — key screens & guards (later)
      ╱────╲      API integration (Jest+Supertest+PG) — PRIMARY, server-side
     ╱──────╲     Service unit (Jest)        — business rules, fast
    ╱────────╲
```

We deliberately invest in the **integration** band rather than chasing a large
mock-heavy unit layer: the modules are thin controllers over SQL, so mocking the
DB would mostly test our mocks.

## 3. Tooling

| Concern | Choice | Why |
|---------|--------|-----|
| Server test runner | **Jest 30** (ESM via `--experimental-vm-modules`) | Already in `devDependencies`; matches the project's native ESM |
| HTTP assertions | **Supertest** | Drives the real Express app in-process, no port binding |
| Test database | **Disposable Postgres 16** (`docker-compose.test.yml`) | Same engine as prod; ephemeral (tmpfs), isolated on port 5434 |
| Client (starter in place) | **Vitest + React Testing Library** | `cd client && npm test`; covers shared UI primitives so far |
| E2E (planned) | **Playwright** | Cross-browser, good CI story |

> **Running the server suite without Docker:** `cd server && npm run test:local`
> runs against a local `it_management_test` Postgres as your OS superuser (auto-creates
> the DB). Use `npm run test:int` when Docker is available (disposable DB).

## 4. Database strategy

Integration tests run against a **real, disposable Postgres** — highest fidelity,
catches SQL/constraint/transition bugs that mocks never would.

- `docker-compose.test.yml` defines a throwaway `postgres:16-alpine` on host port
  **5434** with its data on **tmpfs** (in-memory, vanishes on container stop).
- `server/.env.test` points the app's pool at it. These are throwaway local
  credentials — committed on purpose, never reused for real environments.
- Schema is applied once per run by the **real `migrate.js`** (see
  `server/tests/globalSetup.js`), so tests exercise the production schema.
- Isolation between tests: `resetDb()` (`server/tests/helpers.js`) truncates all
  domain tables in `beforeEach`. Tests share one DB and run **serially**
  (`maxWorkers: 1`).

```
┌─ npm run test:int ────────────────────────────────────────────┐
│ test:db:up   → docker compose up --wait (healthcheck gates)    │
│ globalSetup  → ensure roles, run migrate.js                    │
│ each test    → resetDb() → arrange → act (supertest) → assert  │
│ test:db:down → docker compose down -v (drop container+network) │
└───────────────────────────────────────────────────────────────┘
```

## 5. How to run

Prerequisites: Docker + Docker Compose, Node 20+.

```bash
cd server

# One-shot: DB up → migrate → tests → DB down (use this in CI and day-to-day)
npm run test:int

# Or manage the DB yourself while iterating (faster: no up/down per run)
npm run test:db:up         # start the disposable Postgres
npm test                   # run Jest (repeat as you edit)
npm test -- auth           # run only files matching "auth"
npm run test:db:down       # stop & remove it when done
```

`npm test` alone will fail if the test DB isn't already up — that's expected.

> Note: negative-path tests intentionally trigger the API's error handler, so you
> will see `console.error` lines (e.g. "Invalid credentials") in passing runs.
> Those are the app logging expected 4xx responses, not test failures.

## 6. Conventions

- **Location:** co-locate with the module under test in `__tests__/`, e.g.
  `server/src/modules/auth/__tests__/auth.integration.test.js`.
- **Naming:** `*.integration.test.js` for DB-backed, `*.unit.test.js` for pure.
- **Arrange via helpers, not the API:** use `createUser()` / `tokenFor()` from
  `tests/helpers.js` to set up state; reserve API calls for the behaviour under
  test. (Exception: when the creation path *is* what you're testing.)
- **Assert on response AND side effects:** for anything that should be audited,
  assert the HTTP result *and* the resulting `audit_logs` / `auth_events` row.
- **One behaviour per `it`**, described in plain language. Use `describe.each`
  for matrices (see the RBAC table in the auth test).
- **Traceability:** reference the FR ID(s) in the `describe` block so coverage
  maps back to [TEST-CASES.md](TEST-CASES.md) and the requirements.

## 7. The auth suite as a template

`server/src/modules/auth/__tests__/auth.integration.test.js` is the reference
implementation. To test a new module, copy its shape:

1. `import app` and hit it with `request(app)`.
2. `beforeEach(resetDb)` and `afterAll(() => pool.end())`.
3. Arrange with helpers, act over HTTP, assert on body/status + DB rows.
4. Cover the **RBAC matrix** for each protected route with `describe.each`.

## 8. Coverage goals

| Phase | Target |
|-------|--------|
| Now | Auth + RBAC + audit-on-auth fully covered (done) |
| Next | Every protected route has at least an authn(401)/authz(403)/happy(2xx) triple; state machines (asset, ticket) have transition tests |
| Later | Business-rule unit tests (warranty, renewal, risk score, retention); client component + Playwright happy paths |

We track coverage qualitatively against the FR list in TEST-CASES.md rather than
chasing a single line-coverage %, because a high % on thin SQL wrappers is
misleading. Aim: **every FR has at least one mapped, automated case.**

## 9. CI (recommended)

A single job: start the service container, `npm ci` in `server`, run
`npm run test:int`. Because the DB is ephemeral and on a fixed port, the same
command works locally and in CI with no extra config. Run on every PR to
`Develop` and `main`.

## 10. Issues found & fixed while building this suite

- **Non-portable migrations (FIXED).** `002_equipment_requests.sql` and
  `003_equipment_forward.sql` hard-coded `GRANT ALL ON TABLE equipment_requests
  TO murzilli;`. The `murzilli` role exists only on one developer's machine, so a
  clean migrate failed everywhere else — **including the production
  `docker-compose.yml`, which provisions `itadmin`, not `murzilli`** (i.e. a
  fresh production deploy would have failed to migrate).

  **Fix applied:** both grants are now wrapped in a portability guard so they run
  only when the role is present, and are otherwise skipped harmlessly (the
  migrating user already owns the table):

  ```sql
  DO $$
  BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'murzilli') THEN
      GRANT ALL ON TABLE equipment_requests TO murzilli;
    END IF;
  END $$;
  ```

  Editing the migration files is safe for existing deployments: `migrate.js`
  tracks applied migrations by filename, so already-applied files are not re-run.
  The fix only affects fresh migrates (test DB, CI, new environments).

- **Missing columns — employees (FIXED).** `employees/service.js` reads/writes
  `first_name`, `last_name`, `job_title`, `start_date`, but no migration created
  them, so the whole employees module returned 500. Added migration
  `008_employee_name_fields.sql`.

- **Missing columns — tools (FIXED).** `tools/service.js` writes `admin_email`
  and `billing_cycle`, but migration 005 only added `seats`/`plan`, so tool
  create/update returned 500. Added migration `009_tool_billing.sql`.

- **Asset lifecycle not terminal (FIXED).** `assets/service.js` `assign()` now
  rejects a RETIRED asset (FR-ASSET-03) so it must be restored before reuse.

- **Ticket transitions unvalidated (FIXED).** `update()` now guards status
  changes against a pure state machine (`tickets/status.js`): the documented flow
  and sensible back-steps are allowed; OPEN→CLOSED and reopening a CLOSED ticket
  are rejected (FR-TKT-03).

- **Log tables not actually immutable (FIXED).** Migration `010_immutable_logs.sql`
  adds BEFORE UPDATE/DELETE triggers so `audit_logs` and `lifecycle_events` are
  append-only at the DB level (FR-AUDIT-03 / FR-LC-03). INSERT and (for test
  resets) TRUNCATE are unaffected.

For the full bug/gap register — including the items still open (tool-name
uniqueness, the M365 risk-score formula, and the alert/scheduled-job features the
remaining planned tests depend on) — see the "Bugs & gaps found by this suite"
table in [TEST-CASES.md](TEST-CASES.md).
