# Deployment (Docker)

The whole stack runs as three containers wired together by `docker-compose.yml`:

| Service | What it is | Image |
|---------|------------|-------|
| `db`    | PostgreSQL 16 (data persisted in a Docker volume) | `postgres:16-alpine` |
| `api`   | Express API (runs DB migrations + seeds admin, then serves `/api`) | built from `server/` |
| `web`   | Built React app served by nginx, which also proxies `/api` → `api` | built from `client/` |

Because nginx serves the UI **and** proxies the API on the same origin, there is **no CORS** to configure and the auth cookie "just works".

---

## 1. Run it locally

```bash
# from the project root
cp .env.example .env        # then edit .env (a ready-to-run .env may already exist)
docker compose up --build
```

Open **http://localhost:8080** and log in with the `SEED_EMAIL` / `SEED_PASSWORD` from `.env`
(default `admin@it.local` / `Admin1234!`).

Stop with `Ctrl-C`. To stop and remove containers: `docker compose down`
(add `-v` to also delete the database volume and start fresh).

---

## 2. Let your team use it on the office network (LAN)

1. Run `docker compose up --build -d` on one always-on machine in the office.
2. Find that machine's LAN IP (e.g. `192.168.1.50`).
3. In `.env` set `CLIENT_URL=http://192.168.1.50:8080`, then `docker compose up -d`.
4. Teammates on the same network open `http://192.168.1.50:8080`.

(Allow the port through the host firewall.)

---

## 3. Let people use it from anywhere (the internet)

The app must live on a host with a public address **and HTTPS**. Two common routes:

### Option A — A cloud host (recommended for real use)
Deploy to any Docker-capable host (a VM on DigitalOcean/Hetzner/AWS, or a platform like Render/Railway).

1. Point a domain at the host, e.g. `it.yourcompany.com`.
2. Put HTTPS in front. Easiest: a reverse proxy that auto-issues certificates
   (Caddy or Traefik), forwarding `443` → the `web` container's port `80`.
3. In `.env`:
   ```
   CLIENT_URL=https://it.yourcompany.com
   WEB_PORT=8080
   COOKIE_SECURE=true
   # strong values:
   DB_PASSWORD=...           # openssl rand -hex 16
   JWT_SECRET=...            # openssl rand -hex 48
   SEED_PASSWORD=...
   ```
4. `docker compose up --build -d`.

### Option B — A tunnel (fastest, good for small teams/demos)
Keep running `docker compose up` on your own machine and expose it with a tunnel:

- **Cloudflare Tunnel** (free, gives you an HTTPS URL): point it at `http://localhost:8080`.
- **Tailscale** (private — only people you invite can reach it).
- **ngrok** (`ngrok http 8080`) for a quick temporary HTTPS URL.

With a tunnel you still set `CLIENT_URL` to the public HTTPS URL the tunnel gives you.

---

## Important production notes

- **Secrets:** never commit `.env`. Generate real values:
  `openssl rand -hex 48` for `JWT_SECRET`, a strong `DB_PASSWORD`, a real `SEED_PASSWORD`.
- **HTTPS is required** for off-network use. The refresh-token cookie is `secure`,
  so over plain HTTP (except `localhost`) logins won't persist. Only set
  `COOKIE_SECURE=false` if you knowingly run plain HTTP on a private network.
- **Email:** fill in `SMTP_*` so invites and ticket-reply notifications actually send.
  Leave `SMTP_HOST` blank to just log emails to the API container's console.
- **Database backups:** the data lives in the `pgdata` volume. Back it up with
  `docker compose exec db pg_dump -U $DB_USER it_management > backup.sql`.
- **Updating:** after pulling new code, `docker compose up --build -d`.
  New migrations apply automatically on api startup (tracked in `schema_migrations`).

---

## Useful commands

```bash
docker compose up --build -d        # build + start in background
docker compose logs -f api          # follow API logs (migrations, errors)
docker compose ps                   # container status
docker compose exec db psql -U $DB_USER it_management   # open a DB shell
docker compose down                 # stop (keeps data)
docker compose down -v              # stop + wipe database
```
