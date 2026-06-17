# IT Management Tool

An internal platform for IT teams to manage employees, hardware assets, support tickets, SaaS tools, Microsoft 365 access, and the full onboarding/offboarding lifecycle — with role-based access control, dashboards, and an immutable audit trail. Built on the **PERN stack** (PostgreSQL, Express, React, Node).

---

## Overview

This platform gives IT staff a single place to run day-to-day operations and stay audit-ready. It handles:

* Staff authentication with JWT + role-based access control
* Employee records with soft delete and GDPR-aware retention
* Hardware asset tracking through a defined lifecycle
* Support tickets with SLA tracking and threaded messages
* SaaS tool catalogue, assignments, and spend tracking
* Microsoft 365 license, group, and access management with risk scoring
* Guided onboarding and offboarding workflows
* KPI dashboards with drill-down and CSV export
* An immutable, queryable audit log across every module

The system consists of:

* **React frontend** (`client/`) — Vite + React Router v7
* **Express / Node API** (`server/`) — application logic and RBAC
* **PostgreSQL database** — system of record

---

## Features

### Authentication & Access Control

* Email/password login for IT staff
* JWT access tokens (15 min) + refresh tokens (7 days, HTTP-only cookies)
* Role-based access control: `IT_ADMIN`, `IT_MANAGER`, `AUDITOR`, `READ_ONLY`
* Auth event logging (login / logout / refresh / failed)
* Account lockout after 5 failed attempts + admin notification

### Employee Management

* CRUD with soft delete and 2-year GDPR retention
* Profiles: name, email, department, assigned assets, macOS username, assigned tools, status
* CSV bulk import (partial-success with per-row error reporting)
* Full per-employee activity history across tickets, assets, and access changes

### Asset Management

* CRUD plus retire (no hard delete)
* Lifecycle: Available → Assigned → Repair → Retired
* Reassignment audit trail
* Warranty-expiry alerts (30 days)
* CSV bulk import
* Cost-by-location reporting

### Support Tickets

* Any user can raise a ticket
* Status flow: Open → In Progress → Pending → Resolved → Closed
* Threaded messages (public + internal/staff-only)
* Critical-ticket alerts (email + Slack)
* SLA tracking with breach alerts

### Tools & Subscriptions

* SaaS catalogue management
* Tool–user assignment tracking
* Renewal reminders (60 / 30 / 7 days)
* Monthly SaaS spend on the dashboard
* Deprecate a tool → revoke all access

### Microsoft 365 / Access Management

* Per-employee license tracking
* Group and shared-mailbox access grants
* Access risk scoring per employee
* Periodic access reviews (approve / flag)

### Lifecycle (Onboarding / Offboarding)

* Onboarding workflow (assign assets + tools)
* Offboarding workflow (revoke access + unassign assets + archive)
* Immutable, append-only lifecycle events

### Dashboard & Reporting

* KPIs: employees, assets, open tickets, monthly spend, active licenses
* CSV export per module

### Audit & Compliance

* Immutable audit log: actor, action, entity, before/after, timestamp, IP
* Queryable by date, actor, entity, and action
* Multi-year retention, non-deletable

---

## Architecture

```text
┌───────────────────────┐
│     React Frontend    │  (Vite · React Router v7)
└───────────┬───────────┘
            │ HTTP / JSON  (Bearer token + HTTP-only refresh cookie)
            ▼
┌───────────────────────┐
│   Express / Node API  │  (ESM · Express 5)
│   Auth · RBAC · CRUD  │
└───────────┬───────────┘
            │
            ▼
┌──────────────────┐
│   PostgreSQL DB  │
│  system of record│
└──────────────────┘
```

---

## Project Structure

```text
IT-Management-Tool/
│
├── server/
│   ├── src/
│   │   ├── server.js            # entry point  (node src/server.js)
│   │   ├── app.js               # Express setup + route mounting
│   │   ├── config/
│   │   │   └── db.js            # pg Pool
│   │   ├── middleware/
│   │   │   ├── authenticate.js  # JWT verification
│   │   │   ├── rbac.js          # role → permission map
│   │   │   ├── auditLog.js      # shared audit writer
│   │   │   └── errorHandler.js
│   │   ├── db/
│   │   │   └── migrations/
│   │   │       └── 001_initial_schema.sql
│   │   └── modules/             # one folder per domain
│   │       ├── auth/
│   │       ├── employees/
│   │       ├── assets/
│   │       ├── tickets/
│   │       ├── tools/
│   │       ├── m365/
│   │       ├── lifecycle/
│   │       ├── dashboard/
│   │       └── audit/
│   ├── .env.example
│   └── package.json
│
├── client/
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx              # AuthProvider + RouterProvider
│   │   ├── router.jsx           # react-router-dom v7 browser router
│   │   ├── api/                 # one fetch-wrapper file per module
│   │   ├── store/
│   │   │   └── authStore.js     # React context: login / logout / refresh
│   │   ├── hooks/
│   │   │   └── useAsync.js
│   │   ├── components/
│   │   │   └── layout/
│   │   │       └── AppLayout.jsx
│   │   └── pages/               # one page per module
│   │       ├── auth/
│   │       ├── dashboard/
│   │       ├── employees/
│   │       ├── assets/
│   │       ├── tickets/
│   │       ├── tools/
│   │       ├── m365/
│   │       ├── lifecycle/
│   │       └── audit/
│   ├── .env.example
│   └── package.json
│
└── docs/
    ├── specific-requirement/
    │   ├── Functional-Req.md
    │   └── Non-Functional-Req.md
    └── technical-spec/
        ├── 01-auth.md … 09-audit.md
```

---

## Technology Stack

### Frontend

* React 19
* React Router v7
* Vite 8

### Backend

* Node.js 18+ (ESM — `"type": "module"`)
* Express 5
* PostgreSQL 14+ (`pg`)
* JSON Web Tokens (`jsonwebtoken`, `bcrypt`)

### Tooling

* Jest (server)
* Vitest + React Testing Library (client — to be configured)

---

## Roles & Permissions

| Role | Capabilities |
|------|--------------|
| `IT_ADMIN` | Everything, including staff-user management and unlocking accounts |
| `IT_MANAGER` | All operational actions (CRUD, assignments, lifecycle, reviews) |
| `AUDITOR` | Read everything **plus** audit logs; no mutations |
| `READ_ONLY` | View dashboards and lists; can raise tickets; no audit logs |

---

## Getting Started

> 🚀 **Just want to run and test it?** See **[RUNNING_LOCALLY.md](RUNNING_LOCALLY.md)** —
> a self-contained quickstart (Docker or manual) with login credentials and a guided tour.

### Prerequisites

* Node.js 18+
* PostgreSQL 14+

### 1. Clone

```bash
git clone https://github.com/murzilli-consulting-it/IT-Management-Tool.git
cd IT-Management-Tool
```

### 2. Install dependencies

```bash
# API
cd server && npm install && cd ..

# Frontend
cd client && npm install && cd ..
```

### 3. Configure environment

```bash
# Server
cp server/.env.example server/.env
# Edit server/.env — fill in DB credentials and JWT_SECRET

# Client (optional — defaults to http://localhost:3000/api)
cp client/.env.example client/.env
```

`server/.env` must contain at minimum:

```text
PORT=3000
CLIENT_URL=http://localhost:5173

DB_HOST=localhost
DB_PORT=5432
DB_NAME=it_management
DB_USER=postgres
DB_PASSWORD=your_password

JWT_SECRET=a_long_random_secret_at_least_32_chars
```

### 4. Create the database, migrate, and seed an admin

```bash
createdb it_management            # or: psql -U postgres -c "CREATE DATABASE it_management;"
cd server
npm run migrate                   # applies every migration in src/db/migrations
npm run seed                      # creates the default admin user
cd ..
```

> **Login credentials** (from the seed): **`admin@it.local`** / **`Admin1234!`** (IT Admin).
> Override with `SEED_EMAIL` / `SEED_PASSWORD` before seeding if you like.

### 5. Start the app

```bash
# Terminal 1 — API  →  http://localhost:3000
cd server && npm run dev

# Terminal 2 — Frontend  →  http://localhost:5173
cd client && npm run dev
```

> **Ports:** the API listens on `PORT` from `.env` (default **3000**); Vite's default is **5173**. If you change either, update `CLIENT_URL` in `server/.env` and `VITE_API_URL` in `client/.env` accordingly.

---

## Testing

The backend integration suite runs against a real Postgres:

```bash
cd server

# Against a local Postgres (uses a throwaway `it_management_test` DB):
npm run test:local

# Or against a disposable Postgres in Docker:
npm run test:int
```

The frontend builds with `cd client && npm run build`.

> 📖 See **[RUNNING_LOCALLY.md](RUNNING_LOCALLY.md)** for a self-contained quickstart
> (Docker or manual), login credentials, and a guided tour for testing the app.

---

## Documentation

Detailed module specs live in [`docs/technical-spec/`](docs/technical-spec/):

* `01-auth.md` through `09-audit.md` — tables, endpoints, and tricky logic per module

Functional and non-functional requirements are in [`docs/specific-requirement/`](docs/specific-requirement/).

Suggested build order: Auth + Audit first, then Employees, then Assets / Tickets / Tools / M365 in parallel, then Dashboard, with Lifecycle last as it coordinates the others.

---

## Future Improvements

* Email + Slack alerts for critical tickets and account lockouts
* Scheduled jobs for warranty alerts (FR-ASSET-04), SLA breach checks (FR-TKT-06), and renewal reminders (FR-TOOL-02)
* Single sign-on (SSO / SAML)
* Automated tool revocation APIs (FR-LC-04)
* HRIS integration for employee sync

---

## License

Internal project — license to be determined.
