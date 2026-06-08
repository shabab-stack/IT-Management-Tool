# IT Management Tool

An internal platform for IT teams to manage employees, hardware assets, support tickets, SaaS tools, Microsoft 365 access, and the full onboarding/offboarding lifecycle — with role-based access control, dashboards, and an immutable audit trail. Built on the **PERN stack** (PostgreSQL, Express, React, Node) with **Python** for bulk data processing, reporting, and scheduled jobs.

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

* **React frontend** for IT staff interaction
* **Express / Node API** for application logic and RBAC
* **PostgreSQL database** as the system of record
* **Python services** for CSV bulk import, reporting/analytics, and scheduled jobs (warranty alerts, SLA breach checks, renewal reminders, access reviews)

---

## Features

### Authentication & Access Control

* Email/password login for IT staff
* JWT access tokens (15 min) + refresh tokens (7 days, HTTP-only cookies)
* Role-based access control: `IT_ADMIN`, `IT_MANAGER`, `AUDITOR`, `READ_ONLY`
* Auth event logging (login / logout / refresh / failed)
* Account lockout after repeated failed attempts + admin notification

### Employee Management

* CRUD with soft delete and 2-year GDPR retention
* Profiles: name, email, department, assigned assets, macOS version, assigned tools, status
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

* KPIs: employees, assets, open tickets, monthly spend, expiring licenses
* Drill-down per KPI
* CSV export per module

### Audit & Compliance

* Immutable audit log: actor, action, entity, before/after, timestamp, IP
* Queryable by date, actor, entity, and action
* Multi-year retention, non-deletable

---

## Architecture

```text
┌───────────────────────┐
│     React Frontend    │
└───────────┬───────────┘
            │ HTTP / JSON
            ▼
┌───────────────────────┐
│   Express / Node API  │
│   Auth · RBAC · CRUD  │
└───────────┬───────────┘
            │
            ├───────────────────────┐
            │                       │
            ▼                       ▼
┌──────────────────┐      ┌──────────────────────┐
│   PostgreSQL DB  │      │   Python Services    │
│  system of record│◄─────┤  CSV import          │
└──────────────────┘      │  Reporting/analytics │
                          │  Scheduled jobs      │
                          └──────────┬───────────┘
                                     │
                  ┌──────────────────┼──────────────────┐
                  ▼                  ▼                  ▼
           Warranty alerts    SLA breach checks   Renewal reminders
                                                  + access reviews
```

The Express API owns request handling, authentication, RBAC, and transactional writes. Python services run alongside it for work where Python is the better fit: parsing and validating CSV uploads, computing reports and analytics, and running the scheduled/cron jobs that drive alerts and reminders. Both read and write the same PostgreSQL database.

---

## Project Structure (most important parts)

```text
it-asset-platform/
│
├── server/                  # Express / Node API
│   ├── src/
│   │   ├── modules/         # auth, employees, assets, tickets, tools, m365, lifecycle, dashboard, audit
│   │   ├── middleware/      # auth, RBAC, correlation ID, error handling
│   │   ├── db/              # migrations, queries
│   │   └── app.js
│   └── package.json
│
├── client/                  # React frontend
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   └── App.jsx
│   └── package.json
│
├── services/                # Python services
│   ├── importers/           # CSV bulk import + validation
│   ├── reporting/           # analytics & report generation
│   └── jobs/                # scheduled: warranty, SLA, renewals, access reviews
│
├── docs/                    # technical spec & requirements
│   ├── README.md
│   ├── 01-auth.md … 10-nfr-cross-cutting.md
│   ├── FR-functional-requirements.md
│   └── NFR-non-functional-requirements.md
│
└── README.md
```

---

## Technology Stack

### Frontend

* React
* React Router

### Backend

* Node.js
* Express
* PostgreSQL (`pg` / an ORM such as Prisma or Sequelize)
* JSON Web Tokens (JWT) for auth

### Python Services

* Pandas (CSV parsing / bulk data processing)
* A scheduler (e.g. APScheduler / cron) for jobs
* Reporting & analytics scripts

### Tooling

* Vitest + React Testing Library (frontend)
* Node test runner / Jest (API)
* Pytest (Python services)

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

### Prerequisites

* Node.js 18+
* PostgreSQL 14+
* Python 3.10+

### Install

```bash
git clone <repository-url>
cd IT-Management-Tool

# API
cd server && npm install && cd ..

# Frontend
cd client && npm install && cd ..

# Python services (create + activate a virtual environment, then install)
python -m venv services/.venv
source services/.venv/bin/activate
pip install -r services/requirements.txt
```

> On Windows, activate the virtual environment with `services\.venv\Scripts\activate` instead of `source services/.venv/bin/activate`.

### Configure

Create a `.env` (do **not** commit it) with at least:

```text
DATABASE_URL=postgres://user:password@localhost:5432/it_asset_platform
JWT_SECRET=your_access_token_secret
JWT_REFRESH_SECRET=your_refresh_token_secret
```

### Run database migrations

```bash
cd server && npm run migrate && cd ..
```

### Start the app

```bash
# Terminal 1 — API
cd server && npm run dev

# Terminal 2 — Frontend
cd client && npm run dev
```

* API: `http://localhost:5000`
* Frontend: `http://localhost:3000` (port set in `client/vite.config.js`; Vite's default is 5173)

### Run Python services

Activate the virtual environment first (if it isn't already):

```bash
source services/.venv/bin/activate

# Scheduled jobs
python -m services.jobs.run

# One-off report
python -m services.reporting.spend_report
```

---

## Documentation

Detailed module specs and the full requirements list live in [`docs/`](docs/):

* **[Module one-pagers](docs/README.md)** — tables, endpoints, and tricky logic per module
* **[Functional Requirements](docs/FR-functional-requirements.md)** — all FRs by domain
* **[Non-Functional Requirements](docs/NFR-non-functional-requirements.md)** — performance, security, scalability, compliance

Suggested build order (see the docs README): Auth + Audit first, then Employees, then Assets / Tickets / Tools / M365 in parallel, then Dashboard, with Lifecycle last as it coordinates the others.

---

## Testing

```bash
# API
cd server && npm test

# Frontend
cd client && npm test

# Python services
pytest services/
```

---

## Future Improvements

* Single sign-on (SSO / SAML)
* Multi-tenant support
* Automated tool revocation APIs (Phase 3)
* EHR/HRIS integration for employee sync
* Expanded reporting and forecasting

---

## License

Internal project — license to be determined.
