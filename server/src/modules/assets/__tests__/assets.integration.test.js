/**
 * Asset management integration tests.
 * Traceability: FR-ASSET-01 (CRUD + retire), FR-ASSET-02 (unique serial),
 * FR-ASSET-03 (lifecycle), FR-ASSET-05 (bulk import), FR-ASSET-06 (assignment),
 * FR-ASSET-07 (cost by location), FR-AUTH-03 (RBAC).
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

function newAsset(overrides = {}) {
  return {
    name: 'MacBook Pro 14',
    asset_type: 'Laptop',
    serial_number: `SN-${Math.random().toString(36).slice(2, 10)}`,
    model: 'M3',
    location: 'London',
    purchase_cost: 2000,
    ...overrides,
  };
}

async function createAsset(overrides) {
  const res = await request(app).post('/api/assets').set(...bearer(adminToken)).send(newAsset(overrides));
  expect(res.status).toBe(200);
  return res.body;
}

async function createEmployee() {
  const { rows } = await pool.query(
    `INSERT INTO employees (full_name, email) VALUES ($1,$2) RETURNING *`,
    ['Asset Holder', `holder-${Math.random().toString(36).slice(2)}@corp.test`]
  );
  return rows[0];
}

describe('Asset CRUD (FR-ASSET-01/02)', () => {
  it('creates an asset defaulting to AVAILABLE', async () => {
    const asset = await createAsset({ serial_number: 'SN-ALPHA' });
    expect(asset.id).toEqual(expect.any(String));
    expect(asset.status).toBe('AVAILABLE');
    expect(asset.serial_number).toBe('SN-ALPHA');
  });

  it('enforces unique serial numbers (FR-ASSET-02)', async () => {
    await createAsset({ serial_number: 'SN-DUP' });
    const res = await request(app)
      .post('/api/assets')
      .set(...bearer(adminToken))
      .send(newAsset({ serial_number: 'SN-DUP' }));
    expect(res.status).toBe(500); // surfaced as a DB unique-violation; see note in TEST-CASES
  });

  it('returns 404 for a missing asset', async () => {
    const res = await request(app)
      .get('/api/assets/00000000-0000-0000-0000-000000000000')
      .set(...bearer(adminToken));
    expect(res.status).toBe(404);
  });
});

describe('Asset lifecycle (FR-ASSET-03/06)', () => {
  it('assign sets status ASSIGNED, records the holder, and opens an assignment row', async () => {
    const asset = await createAsset();
    const emp = await createEmployee();

    const res = await request(app)
      .patch(`/api/assets/${asset.id}/assign`)
      .set(...bearer(adminToken))
      .send({ employeeId: emp.id });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ASSIGNED');
    expect(res.body.assigned_to).toBe(emp.id);

    const { rows } = await pool.query(
      `SELECT * FROM asset_assignments WHERE asset_id=$1 AND unassigned_at IS NULL`, [asset.id]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].employee_id).toBe(emp.id);
  });

  it('reassigning closes the previous open assignment', async () => {
    const asset = await createAsset();
    const a = await createEmployee();
    const b = await createEmployee();

    await request(app).patch(`/api/assets/${asset.id}/assign`).set(...bearer(adminToken)).send({ employeeId: a.id });
    await request(app).patch(`/api/assets/${asset.id}/assign`).set(...bearer(adminToken)).send({ employeeId: b.id });

    const open = await pool.query(`SELECT * FROM asset_assignments WHERE asset_id=$1 AND unassigned_at IS NULL`, [asset.id]);
    const closed = await pool.query(`SELECT * FROM asset_assignments WHERE asset_id=$1 AND unassigned_at IS NOT NULL`, [asset.id]);
    expect(open.rows).toHaveLength(1);
    expect(open.rows[0].employee_id).toBe(b.id);
    expect(closed.rows).toHaveLength(1);
    expect(closed.rows[0].employee_id).toBe(a.id);
  });

  it('unassign returns the asset to AVAILABLE and clears the holder', async () => {
    const asset = await createAsset();
    const emp = await createEmployee();
    await request(app).patch(`/api/assets/${asset.id}/assign`).set(...bearer(adminToken)).send({ employeeId: emp.id });

    const res = await request(app).patch(`/api/assets/${asset.id}/unassign`).set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('AVAILABLE');
    expect(res.body.assigned_to).toBeNull();
  });

  it('retire sets RETIRED + retired_at and closes any active assignment (retire ≠ delete)', async () => {
    const asset = await createAsset();
    const emp = await createEmployee();
    await request(app).patch(`/api/assets/${asset.id}/assign`).set(...bearer(adminToken)).send({ employeeId: emp.id });

    const res = await request(app).patch(`/api/assets/${asset.id}/retire`).set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('RETIRED');
    expect(res.body.retired_at).not.toBeNull();

    // The row still exists (not hard-deleted).
    const { rows } = await pool.query('SELECT id FROM assets WHERE id=$1', [asset.id]);
    expect(rows).toHaveLength(1);

    // The active assignment was closed.
    const open = await pool.query(`SELECT 1 FROM asset_assignments WHERE asset_id=$1 AND unassigned_at IS NULL`, [asset.id]);
    expect(open.rows).toHaveLength(0);
  });

  it('restore brings a RETIRED asset back to AVAILABLE', async () => {
    const asset = await createAsset();
    await request(app).patch(`/api/assets/${asset.id}/retire`).set(...bearer(adminToken));
    const res = await request(app).patch(`/api/assets/${asset.id}/restore`).set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('AVAILABLE');
  });

  it('restore on a non-retired asset is rejected with 400', async () => {
    const asset = await createAsset();
    const res = await request(app).patch(`/api/assets/${asset.id}/restore`).set(...bearer(adminToken));
    expect(res.status).toBe(400);
  });

  // FR-ASSET-03: RETIRED is terminal — assign() rejects a retired asset (must restore first).
  it('does not allow assigning a RETIRED asset (transition constraint)', async () => {
    const asset = await createAsset();
    const emp = await createEmployee();
    await request(app).patch(`/api/assets/${asset.id}/retire`).set(...bearer(adminToken));
    const res = await request(app)
      .patch(`/api/assets/${asset.id}/assign`)
      .set(...bearer(adminToken))
      .send({ employeeId: emp.id });
    expect(res.status).toBe(400);
  });
});

describe('Asset repair', () => {
  it('sends an assigned asset to repair (releases the holder, closes the assignment) and back', async () => {
    const asset = await createAsset();
    const emp = await createEmployee();
    await request(app).patch(`/api/assets/${asset.id}/assign`).set(...bearer(adminToken)).send({ employeeId: emp.id });

    const toRepair = await request(app).patch(`/api/assets/${asset.id}/repair`).set(...bearer(adminToken));
    expect(toRepair.status).toBe(200);
    expect(toRepair.body.status).toBe('REPAIR');
    expect(toRepair.body.assigned_to).toBeNull();
    const { rows: open } = await pool.query(`SELECT * FROM asset_assignments WHERE asset_id=$1 AND unassigned_at IS NULL`, [asset.id]);
    expect(open).toHaveLength(0); // assignment was closed

    const back = await request(app).patch(`/api/assets/${asset.id}/repair/return`).set(...bearer(adminToken));
    expect(back.status).toBe(200);
    expect(back.body.status).toBe('AVAILABLE');
  });

  it('cannot send a retired asset for repair', async () => {
    const asset = await createAsset();
    await request(app).patch(`/api/assets/${asset.id}/retire`).set(...bearer(adminToken));
    const res = await request(app).patch(`/api/assets/${asset.id}/repair`).set(...bearer(adminToken));
    expect(res.status).toBe(400);
  });

  it('returning an asset that is not in repair is rejected', async () => {
    const asset = await createAsset();
    const res = await request(app).patch(`/api/assets/${asset.id}/repair/return`).set(...bearer(adminToken));
    expect(res.status).toBe(400);
  });
});

describe('Asset custody history', () => {
  it('returns every assignment newest-first with the current holder open', async () => {
    const asset = await createAsset();
    const first = await createEmployee();
    const second = await createEmployee();

    await request(app).patch(`/api/assets/${asset.id}/assign`).set(...bearer(adminToken)).send({ employeeId: first.id });
    await request(app).patch(`/api/assets/${asset.id}/assign`).set(...bearer(adminToken)).send({ employeeId: second.id });

    const res = await request(app).get(`/api/assets/${asset.id}/history`).set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    // newest first: the current holder, still open
    expect(res.body[0].employee_id).toBe(second.id);
    expect(res.body[0].employee_name).toBe(second.full_name);
    expect(res.body[0].unassigned_at).toBeNull();
    // the prior holder's record was closed
    expect(res.body[1].employee_id).toBe(first.id);
    expect(res.body[1].unassigned_at).not.toBeNull();
  });

  it('404s for a missing asset', async () => {
    const res = await request(app).get('/api/assets/00000000-0000-0000-0000-000000000000/history').set(...bearer(adminToken));
    expect(res.status).toBe(404);
  });
});

describe('Cost-by-location report (FR-ASSET-07)', () => {
  it('sums purchase_cost grouped by location', async () => {
    await createAsset({ serial_number: 'L1', location: 'London', purchase_cost: 1000 });
    await createAsset({ serial_number: 'L2', location: 'London', purchase_cost: 1500 });
    await createAsset({ serial_number: 'D1', location: 'Dubai', purchase_cost: 800 });

    const res = await request(app).get('/api/assets/report/by-location').set(...bearer(adminToken));
    expect(res.status).toBe(200);
    const london = res.body.find((r) => r.location === 'London');
    const dubai = res.body.find((r) => r.location === 'Dubai');
    expect(Number(london.total_cost)).toBe(2500);
    expect(Number(london.count)).toBe(2);
    expect(Number(dubai.total_cost)).toBe(800);
  });
});

describe('Bulk import (FR-ASSET-05)', () => {
  it('reports a per-row error for a duplicate serial', async () => {
    await createAsset({ serial_number: 'SN-EXISTS' });
    const res = await request(app)
      .post('/api/assets/import')
      .set(...bearer(adminToken))
      .send({ rows: [newAsset({ serial_number: 'SN-NEW' }), newAsset({ serial_number: 'SN-EXISTS' })] });

    expect(res.status).toBe(200);
    expect(res.body.filter((r) => r.ok)).toHaveLength(1);
    const failed = res.body.filter((r) => !r.ok);
    expect(failed).toHaveLength(1);
    expect(failed[0].serial).toBe('SN-EXISTS');
  });
});

describe('RBAC on assets (FR-AUTH-03)', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/assets');
    expect(res.status).toBe(401);
  });

  it.each([['AUDITOR'], ['READ_ONLY']])('blocks write (%s) on create', async (role) => {
    const user = await createUser({ role });
    const res = await request(app).post('/api/assets').set('Authorization', `Bearer ${tokenFor(user)}`).send(newAsset());
    expect(res.status).toBe(403);
  });

  it.each([['AUDITOR'], ['READ_ONLY'], ['IT_MANAGER']])('allows read (%s)', async (role) => {
    const user = await createUser({ role });
    const res = await request(app).get('/api/assets').set('Authorization', `Bearer ${tokenFor(user)}`);
    expect(res.status).toBe(200);
  });
});
