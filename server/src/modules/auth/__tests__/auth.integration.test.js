/**
 * Auth & RBAC integration tests.
 *
 * Exercises the real Express app + middleware + service against a real (disposable)
 * Postgres. This file doubles as the reference pattern for testing other modules:
 *   1. import the app, hit it with supertest
 *   2. arrange state with the helpers (createUser / tokenFor)
 *   3. assert on both the HTTP response AND the resulting DB state (e.g. audit rows)
 *
 * Traceability: FR-AUTH-01..05, FR-AUDIT-01.
 */
import { jest } from '@jest/globals';
import crypto from 'crypto';
import request from 'supertest';
import app from '../../../app.js';
import { pool, resetDb, createUser, tokenFor } from '../../../../tests/helpers.js';

// Mirrors the auth service: setup/reset tokens are stored as a sha256 hash.
const hashToken = (raw) => crypto.createHash('sha256').update(raw).digest('hex');

beforeEach(resetDb);
afterAll(() => pool.end());

describe('POST /api/auth/register (public self-signup)', () => {
  it('creates an active READ_ONLY login + an INACTIVE employee record, logs them in', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: 'New Joiner', email: 'joiner@corp.test', password: 'Secret123!' });

    expect(res.status).toBe(201);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.headers['set-cookie'].join()).toMatch(/refreshToken=/);

    const { rows: [u] } = await pool.query('SELECT role, is_active FROM users WHERE email=$1', ['joiner@corp.test']);
    expect(u).toMatchObject({ role: 'READ_ONLY', is_active: true });
    // Employee starts INACTIVE — activated later by onboarding via Lifecycle.
    const { rows: [e] } = await pool.query('SELECT status FROM employees WHERE email=$1 AND deleted_at IS NULL', ['joiner@corp.test']);
    expect(e).toMatchObject({ status: 'INACTIVE' });
  });

  it('rejects a duplicate email (409)', async () => {
    await createUser({ email: 'taken@corp.test', password: 'Secret123!' });
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: 'Dup', email: 'taken@corp.test', password: 'Secret123!' });
    expect(res.status).toBe(409);
  });

  it('rejects a short password (400)', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: 'Shorty', email: 'shorty@corp.test', password: '123' });
    expect(res.status).toBe(400);
  });

  it('rejects a malformed email (400)', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ full_name: 'Bad', email: 'not-an-email', password: 'Secret123!' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login (FR-AUTH-01, FR-AUTH-02)', () => {
  it('returns an access token and sets an HTTP-only refresh cookie for valid credentials', async () => {
    const user = await createUser({ email: 'admin@it.local', password: 'Secret123!' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@it.local', password: 'Secret123!' });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));

    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);

    // A refresh token row was persisted for this user.
    const { rows } = await pool.query('SELECT * FROM refresh_tokens WHERE user_id=$1', [user.id]);
    expect(rows).toHaveLength(1);
  });

  it('is case-insensitive on email', async () => {
    await createUser({ email: 'mixed@it.local', password: 'Secret123!' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'MIXED@IT.LOCAL', password: 'Secret123!' });
    expect(res.status).toBe(200);
  });

  it('rejects a wrong password with 401', async () => {
    await createUser({ email: 'admin@it.local', password: 'Secret123!' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@it.local', password: 'wrong' });
    expect(res.status).toBe(401);
    expect(res.body.accessToken).toBeUndefined();
  });

  it('gives an identical 401 for an unknown email (no user enumeration — FR-AUTH-05)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@it.local', password: 'whatever' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid credentials');
  });

  it('rejects an inactive user even with the correct password', async () => {
    await createUser({ email: 'inactive@it.local', password: 'Secret123!', is_active: false });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'inactive@it.local', password: 'Secret123!' });
    expect(res.status).toBe(401);
  });
});

describe('Account lockout (FR-AUTH-05)', () => {
  it('locks the account after 5 failed attempts, then blocks even the right password', async () => {
    await createUser({ email: 'target@it.local', password: 'Secret123!' });

    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/login').send({ email: 'target@it.local', password: 'bad' });
    }

    const { rows } = await pool.query('SELECT failed_attempts, locked_until FROM users WHERE email=$1', ['target@it.local']);
    expect(rows[0].failed_attempts).toBeGreaterThanOrEqual(5);
    expect(rows[0].locked_until).not.toBeNull();

    // Correct password is now refused because the account is locked.
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'target@it.local', password: 'Secret123!' });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Account locked');
  });

  it('resets the failed-attempt counter on a successful login', async () => {
    await createUser({ email: 'reset@it.local', password: 'Secret123!' });
    await request(app).post('/api/auth/login').send({ email: 'reset@it.local', password: 'bad' });
    await request(app).post('/api/auth/login').send({ email: 'reset@it.local', password: 'bad' });

    await request(app).post('/api/auth/login').send({ email: 'reset@it.local', password: 'Secret123!' });

    const { rows } = await pool.query('SELECT failed_attempts FROM users WHERE email=$1', ['reset@it.local']);
    expect(rows[0].failed_attempts).toBe(0);
  });
});

describe('Refresh token rotation (FR-AUTH-02)', () => {
  it('rotates the refresh token and revokes the old one', async () => {
    await createUser({ email: 'rot@it.local', password: 'Secret123!' });
    const login = await request(app).post('/api/auth/login').send({ email: 'rot@it.local', password: 'Secret123!' });
    const firstCookie = login.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));

    const refreshed = await request(app).post('/api/auth/refresh').set('Cookie', firstCookie);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toEqual(expect.any(String));

    // Reusing the now-rotated (revoked) token is rejected.
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', firstCookie);
    expect(replay.status).toBe(401);
  });

  it('rejects refresh with no cookie', async () => {
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
  });
});

describe('Auth event + audit logging (FR-AUTH-04, FR-AUDIT-01)', () => {
  it('writes a LOGIN auth_event and an immutable audit_log row on success', async () => {
    const user = await createUser({ email: 'log@it.local', password: 'Secret123!' });
    await request(app).post('/api/auth/login').send({ email: 'log@it.local', password: 'Secret123!' });

    const events = await pool.query(`SELECT * FROM auth_events WHERE user_id=$1 AND event_type='LOGIN'`, [user.id]);
    expect(events.rows).toHaveLength(1);

    const audit = await pool.query(`SELECT * FROM audit_logs WHERE actor_id=$1 AND action='LOGIN'`, [user.id]);
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0].entity).toBe('auth');
  });

  it('records a FAILED_LOGIN event for a wrong password', async () => {
    const user = await createUser({ email: 'fail@it.local', password: 'Secret123!' });
    await request(app).post('/api/auth/login').send({ email: 'fail@it.local', password: 'nope' });

    const events = await pool.query(`SELECT * FROM auth_events WHERE user_id=$1 AND event_type='FAILED_LOGIN'`, [user.id]);
    expect(events.rows).toHaveLength(1);
  });
});

/**
 * RBAC matrix (FR-AUTH-03). The central permission map is:
 *   IT_ADMIN   : read, write, delete, manage_users, audit
 *   IT_MANAGER : read, write, delete, audit
 *   AUDITOR    : read, audit
 *   READ_ONLY  : read
 * We verify it end-to-end through two representative endpoints.
 */
describe('RBAC matrix (FR-AUTH-03)', () => {
  it('rejects an unauthenticated request with 401', async () => {
    const res = await request(app).get('/api/auth/users');
    expect(res.status).toBe(401);
  });

  it('rejects a request bearing a garbage token with 401', async () => {
    const res = await request(app).get('/api/auth/users').set('Authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
  });

  // GET /api/auth/users requires the `manage_users` permission (IT_ADMIN only).
  describe.each([
    ['IT_ADMIN', 200],
    ['IT_MANAGER', 403],
    ['AUDITOR', 403],
    ['READ_ONLY', 403],
  ])('GET /api/auth/users as %s', (role, expected) => {
    it(`responds ${expected}`, async () => {
      const user = await createUser({ role });
      const res = await request(app)
        .get('/api/auth/users')
        .set('Authorization', `Bearer ${tokenFor(user)}`);
      expect(res.status).toBe(expected);
    });
  });

  // GET /api/auth/it-staff requires only `read` — every role can reach it.
  describe.each([['IT_ADMIN'], ['IT_MANAGER'], ['AUDITOR'], ['READ_ONLY']])(
    'GET /api/auth/it-staff as %s',
    (role) => {
      it('responds 200', async () => {
        const user = await createUser({ role });
        const res = await request(app)
          .get('/api/auth/it-staff')
          .set('Authorization', `Bearer ${tokenFor(user)}`);
        expect(res.status).toBe(200);
      });
    }
  );
});

/* ── TC-AUTH-16 ── */
describe('Account-lock notification (FR-AUTH-05)', () => {
  it('records a LOCKED auth event + audit entry on the 5th failed attempt', async () => {
    const user = await createUser({ email: 'locknotify@it.local', password: 'Secret123!' });
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/login').send({ email: 'locknotify@it.local', password: 'bad' });
    }
    const events = await pool.query(`SELECT * FROM auth_events WHERE user_id=$1 AND event_type='LOCKED'`, [user.id]);
    expect(events.rows.length).toBeGreaterThanOrEqual(1);
    const audit = await pool.query(`SELECT * FROM audit_logs WHERE actor_id=$1 AND action='LOCKED'`, [user.id]);
    expect(audit.rows.length).toBeGreaterThanOrEqual(1);
  });
});

/* ── TC-AUTH-17 ── */
describe('Refresh-token theft protection (FR-AUTH-02)', () => {
  it('reusing a rotated (revoked) token revokes the whole family', async () => {
    await createUser({ email: 'theft@it.local', password: 'Secret123!' });
    const login = await request(app).post('/api/auth/login').send({ email: 'theft@it.local', password: 'Secret123!' });
    const cookieA = login.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));

    // Legitimate rotation A → B
    const r1 = await request(app).post('/api/auth/refresh').set('Cookie', cookieA);
    expect(r1.status).toBe(200);
    const cookieB = r1.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));

    // Replaying the old token A (now revoked) is rejected AND poisons the family
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', cookieA);
    expect(replay.status).toBe(401);

    // …so the legitimately-rotated B is now dead too
    const r2 = await request(app).post('/api/auth/refresh').set('Cookie', cookieB);
    expect(r2.status).toBe(401);
  });
});

/* ── TC-AUTH-18 ── */
describe('Portal set-password flow (FR-AUTH-01)', () => {
  // Insert an invited (inactive) user with a known setup token.
  async function invite(email, expiresInMs = 60 * 60 * 1000) {
    const raw = crypto.randomBytes(16).toString('hex');
    await pool.query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active, setup_token_hash, setup_token_expires)
       VALUES ($1, 'placeholder', $2, 'READ_ONLY', FALSE, $3, $4)`,
      [email.toLowerCase(), 'Invitee', hashToken(raw), new Date(Date.now() + expiresInMs)]
    );
    return raw;
  }

  it('sets a password from a valid token, then the user can log in', async () => {
    const raw = await invite('invitee@corp.test');
    const set = await request(app).post('/api/auth/set-password').send({ token: raw, password: 'BrandNew123!' });
    expect(set.status).toBe(200);

    const login = await request(app).post('/api/auth/login').send({ email: 'invitee@corp.test', password: 'BrandNew123!' });
    expect(login.status).toBe(200);
    expect(login.body.accessToken).toEqual(expect.any(String));
  });

  it('rejects an expired setup token', async () => {
    const raw = await invite('expired@corp.test', -1000);
    const set = await request(app).post('/api/auth/set-password').send({ token: raw, password: 'BrandNew123!' });
    expect(set.status).toBe(400);
  });

  it('rejects a password shorter than 8 characters', async () => {
    const raw = await invite('shortpw@corp.test');
    const set = await request(app).post('/api/auth/set-password').send({ token: raw, password: 'short' });
    expect(set.status).toBe(400);
  });
});

/* ── TC-AUTH-19 ── */
describe('Forgot-password — no user enumeration (FR-AUTH-01)', () => {
  it('returns 200 for both a known and an unknown email', async () => {
    await createUser({ email: 'real@it.local', password: 'Secret123!' });
    const known = await request(app).post('/api/auth/forgot-password').send({ email: 'real@it.local' });
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@it.local' });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
  });
});

/* ── TC-AUTH-20 ── */
describe('Deactivate user (FR-AUTH-03)', () => {
  it("revokes the deactivated user's active refresh tokens", async () => {
    const admin = await createUser({ role: 'IT_ADMIN' });
    const target = await createUser({ email: 'victim@it.local', password: 'Secret123!', role: 'READ_ONLY' });
    await request(app).post('/api/auth/login').send({ email: 'victim@it.local', password: 'Secret123!' });

    const before = await pool.query('SELECT revoked FROM refresh_tokens WHERE user_id=$1', [target.id]);
    expect(before.rows.length).toBeGreaterThanOrEqual(1);

    const res = await request(app).delete(`/api/auth/users/${target.id}`).set('Authorization', `Bearer ${tokenFor(admin)}`);
    expect(res.status).toBe(200);

    const after = await pool.query('SELECT revoked FROM refresh_tokens WHERE user_id=$1', [target.id]);
    expect(after.rows.length).toBeGreaterThanOrEqual(1);
    expect(after.rows.every((r) => r.revoked === true)).toBe(true);

    // and the user is marked inactive
    const u = await pool.query('SELECT is_active FROM users WHERE id=$1', [target.id]);
    expect(u.rows[0].is_active).toBe(false);
  });

  it('cannot deactivate your own account', async () => {
    const admin = await createUser({ role: 'IT_ADMIN' });
    const res = await request(app).delete(`/api/auth/users/${admin.id}`).set('Authorization', `Bearer ${tokenFor(admin)}`);
    expect(res.status).toBe(400);
  });
});

describe('Promote employee to IT staff (POST /api/auth/staff)', () => {
  async function makeEmployee(email = `emp-${Math.random().toString(36).slice(2)}@corp.test`) {
    const { rows: [e] } = await pool.query(
      `INSERT INTO employees (full_name, email) VALUES ($1,$2) RETURNING *`,
      ['Pat Employee', email]
    );
    return e;
  }

  it('creates an inactive login with a setup token for an employee who has no login yet', async () => {
    const admin = await createUser({ role: 'IT_ADMIN' });
    const emp = await makeEmployee('newstaff@corp.test');

    const res = await request(app).post('/api/auth/staff')
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ employee_id: emp.id, role: 'IT_MANAGER' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ ok: true, email: 'newstaff@corp.test', role: 'IT_MANAGER', invited: true });

    const { rows: [u] } = await pool.query('SELECT role, is_active, setup_token_hash FROM users WHERE email=$1', ['newstaff@corp.test']);
    expect(u.role).toBe('IT_MANAGER');
    expect(u.is_active).toBe(false);          // inactive until they set a password
    expect(u.setup_token_hash).not.toBeNull(); // a one-time setup link was issued
  });

  it('promotes an already-active login in place without resetting it', async () => {
    const admin = await createUser({ role: 'IT_ADMIN' });
    // An employee who already has an active READ_ONLY portal login.
    const emp = await makeEmployee('active@corp.test');
    await createUser({ email: 'active@corp.test', password: 'Secret123!', role: 'READ_ONLY', is_active: true });

    const res = await request(app).post('/api/auth/staff')
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ employee_id: emp.id, role: 'IT_ADMIN' });

    expect(res.status).toBe(201);
    // Role moved READ_ONLY -> IT_ADMIN, so they get a heads-up email (notified), no setup link.
    expect(res.body).toMatchObject({ role: 'IT_ADMIN', invited: false, notified: true });

    const { rows: [u] } = await pool.query('SELECT role, is_active, setup_token_hash FROM users WHERE email=$1', ['active@corp.test']);
    expect(u.role).toBe('IT_ADMIN');
    expect(u.is_active).toBe(true);            // stays active — not locked out
    expect(u.setup_token_hash).toBeNull();     // no setup link forced
  });

  it('does not notify when the active login already has that role', async () => {
    const admin = await createUser({ role: 'IT_ADMIN' });
    const emp = await makeEmployee('already-mgr@corp.test');
    await createUser({ email: 'already-mgr@corp.test', password: 'Secret123!', role: 'IT_MANAGER', is_active: true });

    const res = await request(app).post('/api/auth/staff')
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ employee_id: emp.id, role: 'IT_MANAGER' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ role: 'IT_MANAGER', invited: false, notified: false });
  });

  it('rejects a non-IT role', async () => {
    const admin = await createUser({ role: 'IT_ADMIN' });
    const emp = await makeEmployee();
    const res = await request(app).post('/api/auth/staff')
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ employee_id: emp.id, role: 'READ_ONLY' });
    expect(res.status).toBe(400);
  });

  it('404s for an unknown employee', async () => {
    const admin = await createUser({ role: 'IT_ADMIN' });
    const res = await request(app).post('/api/auth/staff')
      .set('Authorization', `Bearer ${tokenFor(admin)}`)
      .send({ employee_id: '00000000-0000-0000-0000-000000000000', role: 'IT_MANAGER' });
    expect(res.status).toBe(404);
  });

  it('is restricted to user managers (IT_MANAGER cannot promote)', async () => {
    const manager = await createUser({ role: 'IT_MANAGER' });
    const emp = await makeEmployee();
    const res = await request(app).post('/api/auth/staff')
      .set('Authorization', `Bearer ${tokenFor(manager)}`)
      .send({ employee_id: emp.id, role: 'IT_MANAGER' });
    expect(res.status).toBe(403);
  });
});
