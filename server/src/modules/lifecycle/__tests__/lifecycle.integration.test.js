/**
 * Lifecycle (onboarding / offboarding) integration tests.
 * Traceability: FR-LC-01 (onboard), FR-LC-02 (offboard), FR-LC-03 (append-only
 * events), FR-AUTH-03 (RBAC).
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

async function createEmployee() {
  const { rows } = await pool.query(
    `INSERT INTO employees (full_name, email) VALUES ($1,$2) RETURNING *`,
    ['LC User', `lc-${Math.random().toString(36).slice(2)}@corp.test`]
  );
  return rows[0];
}
async function createAsset() {
  const { rows } = await pool.query(
    `INSERT INTO assets (name, asset_type, serial_number) VALUES ('Laptop','Laptop',$1) RETURNING *`,
    [`SN-${Math.random().toString(36).slice(2, 9)}`]
  );
  return rows[0];
}
async function createTool() {
  const { rows } = await pool.query(`INSERT INTO tools (name) VALUES ('Jira') RETURNING *`);
  return rows[0];
}

describe('Onboarding (FR-LC-01)', () => {
  it('assigns assets + tools and appends STARTED/COMPLETE events', async () => {
    const emp = await createEmployee();
    const asset = await createAsset();
    const tool = await createTool();

    const res = await request(app).post('/api/lifecycle/onboard').set(...bearer(adminToken))
      .send({ employee_id: emp.id, asset_ids: [asset.id], tool_ids: [tool.id] });
    expect(res.status).toBe(200);

    // Asset is now assigned to the employee.
    const { rows: [a] } = await pool.query('SELECT status, assigned_to FROM assets WHERE id=$1', [asset.id]);
    expect(a.status).toBe('ASSIGNED');
    expect(a.assigned_to).toBe(emp.id);

    // Tool assignment exists and is active.
    const { rows: ta } = await pool.query('SELECT 1 FROM tool_assignments WHERE tool_id=$1 AND employee_id=$2 AND revoked_at IS NULL', [tool.id, emp.id]);
    expect(ta).toHaveLength(1);

    // Both lifecycle events recorded.
    const { rows: events } = await pool.query(`SELECT event_type FROM lifecycle_events WHERE employee_id=$1 ORDER BY created_at`, [emp.id]);
    expect(events.map((e) => e.event_type)).toEqual(['ONBOARDING_STARTED', 'ONBOARDING_COMPLETE']);
  });
});

describe('Offboarding (FR-LC-02)', () => {
  it('revokes tools + licenses, unassigns assets, soft-deletes the employee, logs events', async () => {
    const emp = await createEmployee();
    const asset = await createAsset();
    const tool = await createTool();
    // Arrange: employee with an assigned asset, tool, and license.
    await request(app).post('/api/lifecycle/onboard').set(...bearer(adminToken))
      .send({ employee_id: emp.id, asset_ids: [asset.id], tool_ids: [tool.id] });
    await pool.query(`INSERT INTO m365_licenses (employee_id, license_type) VALUES ($1,'E5')`, [emp.id]);

    const res = await request(app).post('/api/lifecycle/offboard').set(...bearer(adminToken))
      .send({ employee_id: emp.id });
    expect(res.status).toBe(200);

    // Asset returned to the pool.
    const { rows: [a] } = await pool.query('SELECT status, assigned_to FROM assets WHERE id=$1', [asset.id]);
    expect(a.status).toBe('AVAILABLE');
    expect(a.assigned_to).toBeNull();

    // Tool + license revoked.
    const { rows: activeTools } = await pool.query('SELECT 1 FROM tool_assignments WHERE employee_id=$1 AND revoked_at IS NULL', [emp.id]);
    expect(activeTools).toHaveLength(0);
    const { rows: activeLic } = await pool.query('SELECT 1 FROM m365_licenses WHERE employee_id=$1 AND revoked_at IS NULL', [emp.id]);
    expect(activeLic).toHaveLength(0);

    // Employee soft-deleted.
    const { rows: [e] } = await pool.query('SELECT deleted_at, status FROM employees WHERE id=$1', [emp.id]);
    expect(e.deleted_at).not.toBeNull();
    expect(e.status).toBe('OFFBOARDED');

    // Events recorded.
    const { rows: events } = await pool.query(`SELECT event_type FROM lifecycle_events WHERE employee_id=$1`, [emp.id]);
    expect(events.map((e) => e.event_type)).toEqual(expect.arrayContaining(['OFFBOARDING_STARTED', 'OFFBOARDING_COMPLETE']));
  });
});

describe('Append-only lifecycle events (FR-LC-03)', () => {
  it('records events that are readable via the API', async () => {
    const emp = await createEmployee();
    await request(app).post('/api/lifecycle/onboard').set(...bearer(adminToken)).send({ employee_id: emp.id });
    const res = await request(app).get('/api/lifecycle/events').set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(2);
  });

  // KNOWN GAP (FR-LC-03): the spec says append-only is "enforced at DB level",
  // but lifecycle_events has only a comment — no rule/trigger blocks UPDATE/DELETE.
  // Un-skip once immutability is actually enforced in the schema.
  it.skip('rejects UPDATE/DELETE on lifecycle_events at the DB level (not yet enforced)', async () => {
    const emp = await createEmployee();
    await request(app).post('/api/lifecycle/onboard').set(...bearer(adminToken)).send({ employee_id: emp.id });
    await expect(pool.query(`DELETE FROM lifecycle_events WHERE employee_id=$1`, [emp.id])).rejects.toThrow();
  });
});

describe('RBAC on lifecycle (FR-AUTH-03)', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/lifecycle/events')).status).toBe(401);
  });

  it.each([['AUDITOR'], ['READ_ONLY']])('blocks onboard (%s — needs write)', async (role) => {
    const emp = await createEmployee();
    const user = await createUser({ role });
    const res = await request(app).post('/api/lifecycle/onboard').set(...bearer(tokenFor(user))).send({ employee_id: emp.id });
    expect(res.status).toBe(403);
  });
});
