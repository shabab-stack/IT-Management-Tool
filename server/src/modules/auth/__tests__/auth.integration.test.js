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
import request from 'supertest';
import app from '../../../app.js';
import { pool, resetDb, createUser, tokenFor } from '../../../../tests/helpers.js';

beforeEach(resetDb);
afterAll(() => pool.end());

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
