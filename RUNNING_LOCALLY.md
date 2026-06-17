# Running & Testing Locally

A quick, self-contained guide to get the IT Management Tool running on your machine
and log in to try it out. Two ways: **Docker** (least setup) or **Manual** (Node + Postgres).

---

## 🔑 Login credentials

After seeding the database (a step in both paths below), sign in with the default admin:

| Field    | Value            |
| -------- | ---------------- |
| **Email**    | `admin@it.local` |
| **Password** | `Admin1234!`     |
| **Role**     | IT Admin (full access) |

> This account is created by the seed script. You can change it via `SEED_EMAIL` /
> `SEED_PASSWORD` in the environment before seeding.

You can also create extra accounts from the UI:
- **Sign up** on the landing page → creates a normal **employee** (READ_ONLY) login and drops you into the self-service workspace.
- **IT Staff Users** (admin only) → promote an existing employee to IT Manager / IT Admin.

---

## Prerequisites

- **Node.js 18+** and **PostgreSQL 14+**, _or_
- **Docker** (Docker Desktop) for the all-in-one option.

---

## Option A — Docker (easiest)

From the repo root:

```bash
# 1. Create the root .env (defaults are fine for local)
cp .env.example .env        # if .env.example exists; otherwise see the keys below

# 2. Build & start Postgres + API + web
docker compose up -d --build

# 3. Apply the schema and seed the admin user (one-time)
docker compose exec server npm run migrate
docker compose exec server npm run seed
```

Then open **http://localhost:8080** and log in with the credentials above.

Stop everything with `docker compose down` (add `-v` to also wipe the database).

Minimum `.env` keys for Docker (root of repo):

```text
WEB_PORT=8080
CLIENT_URL=http://localhost:8080
DB_NAME=it_management
DB_USER=itadmin
DB_PASSWORD=local-dev-pw
JWT_SECRET=replace-with-a-long-random-string-32-chars-min
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
SEED_EMAIL=admin@it.local
SEED_PASSWORD=Admin1234!
SEED_NAME=IT Admin
```

---

## Option B — Manual (Node + local Postgres)

### 1. Install dependencies

```bash
cd server && npm install && cd ..
cd client && npm install && cd ..
```

### 2. Configure the API environment

```bash
cp server/.env.example server/.env
```

Edit `server/.env` so it has at least:

```text
PORT=3000
CLIENT_URL=http://localhost:5173

DB_HOST=localhost
DB_PORT=5432
DB_NAME=it_management
DB_USER=postgres
DB_PASSWORD=your_password

JWT_SECRET=replace-with-a-long-random-string-32-chars-min

# Required for cookie-based login over plain http://localhost
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
```

The client defaults to `http://localhost:3000/api`, so a `client/.env` is optional.

### 3. Create the database, run migrations, seed the admin

```bash
createdb it_management            # or: psql -U postgres -c "CREATE DATABASE it_management;"
cd server
npm run migrate                   # applies every migration in src/db/migrations
npm run seed                      # creates the admin user (admin@it.local / Admin1234!)
cd ..
```

### 4. Start the app (two terminals)

```bash
# Terminal 1 — API  →  http://localhost:3000
cd server && npm run dev

# Terminal 2 — Web  →  http://localhost:5173
cd client && npm run dev
```

Open **http://localhost:5173** and log in.

---

## What to try after logging in

A freshly seeded database only contains the admin user — add a bit of data to explore:

1. **Employees → Add** — new hires are created **Inactive**.
2. **Lifecycle → Onboard Employee** — pick the new hire to activate them (assign a device/tool); this logs lifecycle events.
3. **Assets → Add**, then open an asset to **Assign**, **Send for Repair**, or **Retire** it. Each asset has a QR code that opens a public device page.
4. **IT Tickets**, **Equipment Requests**, **Tools & Apps**, **M365 & Email** — core day-to-day modules.
5. **Switch to My Workspace** (sidebar footer) — IT staff can flip into the employee self-service view (request equipment, raise tickets, see their devices) and back.
6. **Dashboard** — KPIs, status breakdowns, warranties and recent activity.

### Email (optional)
The app sends emails for invites, equipment-request decisions, welcome notes, etc. If
no SMTP is configured, those sends are **logged to the API console** instead of failing —
so everything works without setting up a mail server. To send real email, set
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` in `server/.env`.

---

## Running the tests

The backend has an integration test suite (runs against a real Postgres).

```bash
cd server

# Against a local Postgres (creates/uses a throwaway `it_management_test` DB):
npm run test:local

# Or against a disposable Postgres in Docker:
npm run test:int
```

The frontend builds with `cd client && npm run build`.

---

## Ports & troubleshooting

| Service | Manual | Docker |
| ------- | ------ | ------ |
| Web     | 5173   | 8080   |
| API     | 3000   | 3000   |
| Postgres| 5432   | 5432   |

- **Can't log in / immediately logged out** → set `COOKIE_SECURE=false` and `COOKIE_SAMESITE=lax` in `server/.env` (the auth refresh cookie is rejected over plain HTTP otherwise).
- **API won't start / DB errors** → check the `DB_*` values in `server/.env` and that Postgres is running (`pg_isready`).
- **Web loads but every request fails** → make sure the API is up on port 3000, or set `VITE_API_URL` in `client/.env` to point at it.
- **"relation does not exist"** → you skipped `npm run migrate`.
- **Login says invalid credentials** → you skipped `npm run seed`.
