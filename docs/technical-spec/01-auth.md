# Module 1 — Authentication & Access Control

**Covers:** FR-AUTH-01..05 · **Build order:** FIRST (everything depends on it)

## What it does
Staff login (email/password), issues short JWT access tokens + long refresh tokens, and enforces RBAC across every other module. Every protected endpoint validates a token from here and checks the caller's role. Also logs all auth events and locks accounts after repeated failures.

## Key tables
- **users** — `id` PK, `email` (unique, lowercased), `password_hash` (bcrypt/argon2, never plaintext), `role` (IT_ADMIN | IT_MANAGER | AUDITOR | READ_ONLY), `full_name`, `is_active`, `failed_attempts`, `locked_until`, timestamps.
- **refresh_tokens** — `id` PK, `user_id` FK, `token_hash` (store hash, not raw), `expires_at`, `revoked`, `created_at`.
- **auth_events** — `id` PK, `user_id` FK (NULL for unknown-email failures), `event_type` (LOGIN | LOGOUT | REFRESH | FAILED_LOGIN | LOCKED), `ip_address`, `user_agent`, `created_at`.

## Main endpoints
- `POST /auth/login` (public) → `{access_token}` + sets HTTP-only refresh cookie
- `POST /auth/refresh` (cookie) → new access token, rotates refresh token
- `POST /auth/logout` (auth) → revoke refresh token, clear cookie
- `GET /auth/me` (auth) → current user
- `POST /auth/users` (IT_ADMIN) → create staff user
- `PATCH /auth/users/:id/unlock` (IT_ADMIN) → clear lock, reset attempts

## Tricky logic
- **Account lock:** increment `failed_attempts` on bad password; at 5 → lock + LOCKED event + notify admin. **Must reset to 0 on next success** or users get permanently locked after sporadic typos.
- **Unknown email:** return identical error + timing as wrong-password (no user enumeration). Log with `user_id` NULL.
- **Refresh rotation:** every refresh issues a NEW refresh token and revokes the old one. A revoked token presented again = possible theft → revoke the whole token family, force re-login.
- **Token storage:** access token in client memory only; refresh token HTTP-only/Secure/SameSite cookie, never readable by JS. Store only the hash server-side.
- **RBAC:** use a central permission map, not scattered if-checks. AUDITOR = read everything + audit logs, no mutate. READ_ONLY = dashboards/lists, no audit logs. IT_MANAGER = all operations. IT_ADMIN = + user management.
- **Clock skew:** allow ~30s leeway on access-token expiry to avoid rejecting valid tokens at the boundary.

## Dependencies
Needs the Audit module (events mirror the audit log) and an email service (lock alerts). **Everything breaks if this is down** — no module is reachable without token validation.
