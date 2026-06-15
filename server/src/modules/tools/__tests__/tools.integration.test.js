/**
 * Tools & subscriptions integration tests.
 * Traceability: FR-TOOL-01 (catalogue), FR-TOOL-03 (assignments + seats),
 * FR-TOOL-05 (deprecate → revoke), FR-AUTH-03 (RBAC).
 */
import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../../../app.js';
import { pool, resetDb, createUser, tokenFor } from '../../../../tests/helpers.js';

let adminToken;

beforeEach(async () => {
  await resetDb();
  adminToken = tokenFor(await createUser({ role: 'IT_ADMIN' }));
});
afterAll(() => pool.end());

const bearer = (t) => ['Authorization', `Bearer ${t}`];

async function createTool(overrides = {}) {
  const res = await request(app)
    .post('/api/tools')
    .set(...bearer(adminToken))
    .send({ name: 'Figma', category: 'Design', monthly_cost: 15, ...overrides });
  expect(res.status).toBe(200);
  return res.body;
}

async function createEmployee() {
  const { rows } = await pool.query(
    `INSERT INTO employees (full_name, email) VALUES ($1,$2) RETURNING *`,
    ['Tool User', `tu-${Math.random().toString(36).slice(2)}@corp.test`]
  );
  return rows[0];
}

describe('Catalogue (FR-TOOL-01)', () => {
  it('creates and lists a tool', async () => {
    await createTool({ name: 'Slack' });
    const list = await request(app).get('/api/tools').set(...bearer(adminToken));
    expect(list.status).toBe(200);
    expect(list.body.map((t) => t.name)).toContain('Slack');
  });
});

describe('Assignments & seats (FR-TOOL-03)', () => {
  it('assigns a user and reflects it in the used count + members', async () => {
    const tool = await createTool();
    const emp = await createEmployee();
    const res = await request(app).post(`/api/tools/${tool.id}/assign`).set(...bearer(adminToken)).send({ employeeId: emp.id });
    expect(res.status).toBe(200);

    const list = await request(app).get('/api/tools').set(...bearer(adminToken));
    const row = list.body.find((t) => t.id === tool.id);
    expect(row.used).toBe(1);
    expect(row.members.map((m) => m.id)).toContain(emp.id);
  });

  it('enforces the seat limit', async () => {
    const tool = await createTool({ seats: 1 });
    const a = await createEmployee();
    const b = await createEmployee();
    const first = await request(app).post(`/api/tools/${tool.id}/assign`).set(...bearer(adminToken)).send({ employeeId: a.id });
    expect(first.status).toBe(200);
    const second = await request(app).post(`/api/tools/${tool.id}/assign`).set(...bearer(adminToken)).send({ employeeId: b.id });
    expect(second.status).toBe(400);
  });

  it('re-activating an existing member is allowed even at capacity', async () => {
    const tool = await createTool({ seats: 1 });
    const emp = await createEmployee();
    await request(app).post(`/api/tools/${tool.id}/assign`).set(...bearer(adminToken)).send({ employeeId: emp.id });
    await request(app).delete(`/api/tools/${tool.id}/assign/${emp.id}`).set(...bearer(adminToken)); // revoke
    const reassign = await request(app).post(`/api/tools/${tool.id}/assign`).set(...bearer(adminToken)).send({ employeeId: emp.id });
    expect(reassign.status).toBe(200);
  });

  it('revoking a user sets revoked_at and drops the used count', async () => {
    const tool = await createTool();
    const emp = await createEmployee();
    await request(app).post(`/api/tools/${tool.id}/assign`).set(...bearer(adminToken)).send({ employeeId: emp.id });
    await request(app).delete(`/api/tools/${tool.id}/assign/${emp.id}`).set(...bearer(adminToken));

    const { rows } = await pool.query(`SELECT revoked_at FROM tool_assignments WHERE tool_id=$1 AND employee_id=$2`, [tool.id, emp.id]);
    expect(rows[0].revoked_at).not.toBeNull();
    const list = await request(app).get('/api/tools').set(...bearer(adminToken));
    expect(list.body.find((t) => t.id === tool.id).used).toBe(0);
  });
});

describe('Deprecate cascade (FR-TOOL-05)', () => {
  it('marks the tool deprecated and revokes all active assignments', async () => {
    const tool = await createTool();
    const a = await createEmployee();
    const b = await createEmployee();
    await request(app).post(`/api/tools/${tool.id}/assign`).set(...bearer(adminToken)).send({ employeeId: a.id });
    await request(app).post(`/api/tools/${tool.id}/assign`).set(...bearer(adminToken)).send({ employeeId: b.id });

    const res = await request(app).patch(`/api/tools/${tool.id}/deprecate`).set(...bearer(adminToken));
    expect(res.status).toBe(200);

    const { rows: [t] } = await pool.query(`SELECT is_deprecated FROM tools WHERE id=$1`, [tool.id]);
    expect(t.is_deprecated).toBe(true);
    const { rows: active } = await pool.query(`SELECT 1 FROM tool_assignments WHERE tool_id=$1 AND revoked_at IS NULL`, [tool.id]);
    expect(active).toHaveLength(0);
  });
});

describe('RBAC on tools (FR-AUTH-03)', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/tools')).status).toBe(401);
  });

  it.each([['AUDITOR'], ['READ_ONLY']])('blocks create (%s — needs write)', async (role) => {
    const user = await createUser({ role });
    const res = await request(app).post('/api/tools').set(...bearer(tokenFor(user))).send({ name: 'X' });
    expect(res.status).toBe(403);
  });

  it('permanent delete: AUDITOR blocked (no delete), IT_MANAGER allowed', async () => {
    const tool = await createTool();
    const auditor = await createUser({ role: 'AUDITOR' });
    const blocked = await request(app).delete(`/api/tools/${tool.id}`).set(...bearer(tokenFor(auditor)));
    expect(blocked.status).toBe(403);

    const manager = await createUser({ role: 'IT_MANAGER' });
    const allowed = await request(app).delete(`/api/tools/${tool.id}`).set(...bearer(tokenFor(manager)));
    expect(allowed.status).toBe(200);
  });
});
