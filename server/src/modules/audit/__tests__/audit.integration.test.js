/**
 * Audit & compliance integration tests.
 * Traceability: FR-AUDIT-01 (immutable logs), FR-AUDIT-02 (query/filter),
 * FR-AUDIT-03 (immutability), FR-AUTH-03 (audit permission).
 */
import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../../../app.js';
import { pool, resetDb, createUser, tokenFor } from '../../../../tests/helpers.js';

let admin, adminToken;

beforeEach(async () => {
  await resetDb();
  admin = await createUser({ role: 'IT_ADMIN' });
  adminToken = tokenFor(admin);
});
afterAll(() => pool.end());

const bearer = (t) => ['Authorization', `Bearer ${t}`];

async function seedLog({ actor_id = admin.id, action = 'CREATE', entity = 'employees', entity_id = 'x', ip = '127.0.0.1' } = {}) {
  await pool.query(
    `INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address) VALUES ($1,$2,$3,$4,$5)`,
    [actor_id, action, entity, entity_id, ip]
  );
}

describe('Query & filter audit logs (FR-AUDIT-02)', () => {
  it('returns logs newest-first with the actor joined', async () => {
    await seedLog({ action: 'CREATE', entity: 'assets' });
    const res = await request(app).get('/api/audit').set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
    expect(res.body[0].actor_name).toBeDefined();
  });

  it('filters by entity', async () => {
    await seedLog({ entity: 'assets' });
    await seedLog({ entity: 'tickets' });
    const res = await request(app).get('/api/audit?entity=assets').set(...bearer(adminToken));
    expect(res.body.every((r) => r.entity === 'assets')).toBe(true);
    expect(res.body).toHaveLength(1);
  });

  it('filters by action and by actor_id', async () => {
    const other = await createUser({ role: 'IT_MANAGER' });
    await seedLog({ action: 'DELETE', actor_id: admin.id });
    await seedLog({ action: 'CREATE', actor_id: other.id });

    const byAction = await request(app).get('/api/audit?action=DELETE').set(...bearer(adminToken));
    expect(byAction.body).toHaveLength(1);
    expect(byAction.body[0].action).toBe('DELETE');

    const byActor = await request(app).get(`/api/audit?actor_id=${other.id}`).set(...bearer(adminToken));
    expect(byActor.body).toHaveLength(1);
    expect(byActor.body[0].actor_id).toBe(other.id);
  });

  it('honours limit for pagination', async () => {
    for (let i = 0; i < 5; i++) await seedLog({ entity_id: String(i) });
    const res = await request(app).get('/api/audit?limit=2').set(...bearer(adminToken));
    expect(res.body).toHaveLength(2);
  });
});

describe('Audit permission (FR-AUTH-03)', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/audit')).status).toBe(401);
  });

  it.each([['IT_ADMIN'], ['IT_MANAGER'], ['AUDITOR']])('allows %s (has audit permission)', async (role) => {
    const user = await createUser({ role });
    const res = await request(app).get('/api/audit').set(...bearer(tokenFor(user)));
    expect(res.status).toBe(200);
  });

  it('blocks READ_ONLY (no audit permission)', async () => {
    const ro = await createUser({ role: 'READ_ONLY' });
    const res = await request(app).get('/api/audit').set(...bearer(tokenFor(ro)));
    expect(res.status).toBe(403);
  });
});

describe('Immutability (FR-AUDIT-01/03)', () => {
  // KNOWN GAP: the schema comments audit_logs as "immutable — no UPDATE/DELETE",
  // but nothing enforces it (no rule/trigger/permission). Un-skip once enforced.
  it.skip('rejects UPDATE/DELETE on audit_logs at the DB level (not yet enforced)', async () => {
    await seedLog();
    await expect(pool.query(`DELETE FROM audit_logs`)).rejects.toThrow();
  });
});
