/**
 * Dashboard & reporting integration tests.
 * Traceability: FR-DASH-01 (KPIs), FR-DASH-03 (CSV export), FR-AUTH-03 (RBAC).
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

describe('KPIs (FR-DASH-01)', () => {
  it('counts active employees, non-retired assets, open tickets, SaaS spend and active licenses', async () => {
    // Active + offboarded employees
    const { rows: [active] } = await pool.query(`INSERT INTO employees (full_name,email,status) VALUES ('A','a@c.test','ACTIVE') RETURNING id`);
    await pool.query(`INSERT INTO employees (full_name,email,status) VALUES ('B','b@c.test','ACTIVE')`);
    await pool.query(`INSERT INTO employees (full_name,email,status,deleted_at) VALUES ('Gone','g@c.test','OFFBOARDED',NOW())`);
    // Assets: 1 available, 1 retired (excluded)
    await pool.query(`INSERT INTO assets (name,asset_type,serial_number,status) VALUES ('L1','Laptop','S1','AVAILABLE')`);
    await pool.query(`INSERT INTO assets (name,asset_type,serial_number,status) VALUES ('L2','Laptop','S2','RETIRED')`);
    // Tickets: 1 open, 1 closed (excluded)
    await pool.query(`INSERT INTO tickets (title,status) VALUES ('open one','OPEN')`);
    await pool.query(`INSERT INTO tickets (title,status) VALUES ('done','CLOSED')`);
    // Tools: 1 active (10), 1 deprecated (excluded)
    await pool.query(`INSERT INTO tools (name,monthly_cost,is_deprecated) VALUES ('T1',10,FALSE)`);
    await pool.query(`INSERT INTO tools (name,monthly_cost,is_deprecated) VALUES ('T2',99,TRUE)`);
    // License for the active employee
    await pool.query(`INSERT INTO m365_licenses (employee_id,license_type) VALUES ($1,'E5')`, [active.id]);

    const res = await request(app).get('/api/dashboard/kpis').set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.active_employees).toBe(2);
    expect(res.body.active_assets).toBe(1);
    expect(res.body.open_tickets).toBe(1);
    expect(res.body.monthly_saas_spend).toBe(10);
    expect(res.body.active_licenses).toBe(1);
  });
});

describe('CSV export (FR-DASH-03)', () => {
  it('exports a module as CSV with a header row and attachment headers', async () => {
    await pool.query(`INSERT INTO employees (full_name,email,department,status) VALUES ('Csv One','csv@c.test','IT','ACTIVE')`);
    const res = await request(app).get('/api/dashboard/export/employees').set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename=/);
    expect(res.text.split('\n')[0]).toContain('full_name');
    expect(res.text).toContain('csv@c.test');
  });

  it('rejects an unknown module with 400', async () => {
    const res = await request(app).get('/api/dashboard/export/not-a-module').set(...bearer(adminToken));
    expect(res.status).toBe(400);
  });
});

describe('RBAC on dashboard (FR-AUTH-03)', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/dashboard/kpis')).status).toBe(401);
  });

  it('allows READ_ONLY (dashboard needs only read)', async () => {
    const ro = await createUser({ role: 'READ_ONLY' });
    const res = await request(app).get('/api/dashboard/kpis').set(...bearer(tokenFor(ro)));
    expect(res.status).toBe(200);
  });
});
