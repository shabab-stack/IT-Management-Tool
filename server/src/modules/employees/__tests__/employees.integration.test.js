/**
 * Employee management integration tests.
 * Traceability: FR-EMP-01 (CRUD + soft delete), FR-EMP-03 (CSV/bulk import),
 * FR-AUTH-03 (RBAC on write/delete).
 */
import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../../../app.js';
import { pool, resetDb, createUser, tokenFor } from '../../../../tests/helpers.js';

let adminToken;

beforeEach(async () => {
  await resetDb();
  const admin = await createUser({ role: 'IT_ADMIN' });
  adminToken = tokenFor(admin);
});
afterAll(() => pool.end());

const bearer = (t) => ['Authorization', `Bearer ${t}`];

function newEmployee(overrides = {}) {
  return {
    first_name: 'Ada',
    last_name: 'Lovelace',
    email: `ada-${Math.random().toString(36).slice(2)}@corp.test`,
    department: 'Engineering',
    job_title: 'Engineer',
    ...overrides,
  };
}

describe('Employee CRUD (FR-EMP-01)', () => {
  it('creates an employee and reads it back', async () => {
    const create = await request(app)
      .post('/api/employees')
      .set(...bearer(adminToken))
      .send(newEmployee({ email: 'ada@corp.test' }));

    expect(create.status).toBe(200);
    expect(create.body.id).toEqual(expect.any(String));
    expect(create.body.email).toBe('ada@corp.test');
    expect(create.body.full_name).toBe('Ada Lovelace');

    const get = await request(app)
      .get(`/api/employees/${create.body.id}`)
      .set(...bearer(adminToken));
    expect(get.status).toBe(200);
    expect(get.body.email).toBe('ada@corp.test');
  });

  it('lists only non-deleted employees', async () => {
    await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee());
    const list = await request(app).get('/api/employees').set(...bearer(adminToken));
    expect(list.status).toBe(200);
    expect(Array.isArray(list.body)).toBe(true);
    expect(list.body).toHaveLength(1);
  });

  it('updates an employee', async () => {
    const created = await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee());
    const upd = await request(app)
      .patch(`/api/employees/${created.body.id}`)
      .set(...bearer(adminToken))
      .send({ department: 'IT' });
    expect(upd.status).toBe(200);
    expect(upd.body.department).toBe('IT');
  });

  it('returns 404 for a missing employee', async () => {
    const res = await request(app)
      .get('/api/employees/00000000-0000-0000-0000-000000000000')
      .set(...bearer(adminToken));
    expect(res.status).toBe(404);
  });
});

describe('Employee history (FR-EMP-06)', () => {
  it('returns device and tool assignments with their dates', async () => {
    const create = await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee());
    const empId = create.body.id;

    // a device assignment and a tool grant for this employee
    const { rows: [asset] } = await pool.query(
      `INSERT INTO assets (name, asset_type, serial_number) VALUES ('Dell XPS','Laptop',$1) RETURNING id`,
      [`SN-${Math.random().toString(36).slice(2)}`]
    );
    await pool.query(`INSERT INTO asset_assignments (asset_id, employee_id) VALUES ($1,$2)`, [asset.id, empId]);
    const { rows: [tool] } = await pool.query(`INSERT INTO tools (name) VALUES ('Figma') RETURNING id`);
    await pool.query(`INSERT INTO tool_assignments (tool_id, employee_id) VALUES ($1,$2)`, [tool.id, empId]);

    const res = await request(app).get(`/api/employees/${empId}/history`).set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.assets).toHaveLength(1);
    expect(res.body.assets[0]).toMatchObject({ name: 'Dell XPS', asset_type: 'Laptop' });
    expect(res.body.tools).toHaveLength(1);
    expect(res.body.tools[0]).toMatchObject({ name: 'Figma' });
    expect(res.body.tools[0].assigned_at).toBeTruthy();
  });
});

describe('Soft delete + GDPR retention (FR-EMP-01/05)', () => {
  it('soft-deletes: row is retained, marked OFFBOARDED, hidden from list', async () => {
    const created = await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee());
    const id = created.body.id;

    const del = await request(app).delete(`/api/employees/${id}`).set(...bearer(adminToken));
    expect(del.status).toBe(200);

    // Hidden from the API list...
    const list = await request(app).get('/api/employees').set(...bearer(adminToken));
    expect(list.body.find((e) => e.id === id)).toBeUndefined();

    // ...but the row is retained with deleted_at set and status OFFBOARDED.
    const { rows } = await pool.query('SELECT deleted_at, status FROM employees WHERE id=$1', [id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].deleted_at).not.toBeNull();
    expect(rows[0].status).toBe('OFFBOARDED');
  });

  it('lists offboarded employees only when ?offboarded=true', async () => {
    const active = await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee({ email: 'active@corp.test' }));
    const gone = await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee({ email: 'gone@corp.test' }));
    await request(app).delete(`/api/employees/${gone.body.id}`).set(...bearer(adminToken));

    // Default list: only the active employee.
    const def = await request(app).get('/api/employees').set(...bearer(adminToken));
    expect(def.body.map((e) => e.id)).toContain(active.body.id);
    expect(def.body.map((e) => e.id)).not.toContain(gone.body.id);

    // Offboarded list: only the soft-deleted employee.
    const off = await request(app).get('/api/employees?offboarded=true').set(...bearer(adminToken));
    expect(off.body.map((e) => e.id)).toContain(gone.body.id);
    expect(off.body.map((e) => e.id)).not.toContain(active.body.id);
    expect(off.body.every((e) => e.status === 'OFFBOARDED')).toBe(true);
  });
});

describe('Bulk import (FR-EMP-03)', () => {
  it('reports partial success with a per-row error for a duplicate email', async () => {
    await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee({ email: 'dupe@corp.test' }));

    const res = await request(app)
      .post('/api/employees/import')
      .set(...bearer(adminToken))
      .send({
        rows: [
          newEmployee({ email: 'fresh@corp.test' }),
          newEmployee({ email: 'dupe@corp.test' }), // collides with existing UNIQUE email
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    const ok = res.body.filter((r) => r.ok);
    const failed = res.body.filter((r) => !r.ok);
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(failed[0].email).toBe('dupe@corp.test');
  });
});

describe('RBAC on employees (FR-AUTH-03)', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/employees');
    expect(res.status).toBe(401);
  });

  it.each([
    ['AUDITOR'],
    ['READ_ONLY'],
  ])('blocks create for %s (no write permission)', async (role) => {
    const user = await createUser({ role });
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${tokenFor(user)}`)
      .send(newEmployee());
    expect(res.status).toBe(403);
  });

  it.each([
    ['AUDITOR'],
    ['READ_ONLY'],
    ['IT_MANAGER'],
  ])('allows read for %s', async (role) => {
    const user = await createUser({ role });
    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${tokenFor(user)}`);
    expect(res.status).toBe(200);
  });

  it('allows delete for IT_MANAGER (has delete permission)', async () => {
    const created = await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee());
    const manager = await createUser({ role: 'IT_MANAGER' });
    const res = await request(app)
      .delete(`/api/employees/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenFor(manager)}`);
    expect(res.status).toBe(200);
  });

  it('blocks delete for AUDITOR (no delete permission)', async () => {
    const created = await request(app).post('/api/employees').set(...bearer(adminToken)).send(newEmployee());
    const auditor = await createUser({ role: 'AUDITOR' });
    const res = await request(app)
      .delete(`/api/employees/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenFor(auditor)}`);
    expect(res.status).toBe(403);
  });
});
