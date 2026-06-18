/**
 * M365 / access management integration tests.
 * Traceability: FR-M365-01 (licenses), FR-M365-02 (groups & mailboxes),
 * FR-M365-04 (access review approve/flag), FR-AUTH-03 (RBAC).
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
    ['M365 User', `m365-${Math.random().toString(36).slice(2)}@corp.test`]
  );
  return rows[0];
}

describe('Licenses (FR-M365-01)', () => {
  it('assigns and lists a license, then revokes it (drops from active list)', async () => {
    const emp = await createEmployee();
    const assign = await request(app).post('/api/m365/licenses').set(...bearer(adminToken))
      .send({ employee_id: emp.id, license_type: 'E5' });
    expect(assign.status).toBe(200);

    let list = await request(app).get('/api/m365/licenses').set(...bearer(adminToken));
    expect(list.body.find((l) => l.id === assign.body.id)).toBeDefined();

    const revoke = await request(app).delete(`/api/m365/licenses/${assign.body.id}`).set(...bearer(adminToken));
    expect(revoke.status).toBe(200);

    list = await request(app).get('/api/m365/licenses').set(...bearer(adminToken));
    expect(list.body.find((l) => l.id === assign.body.id)).toBeUndefined();
  });
});

describe('Groups & members (FR-M365-02)', () => {
  it('creates a group and tracks membership count + members', async () => {
    const group = (await request(app).post('/api/m365/groups').set(...bearer(adminToken))
      .send({ name: 'Engineering', type: 'GROUP' })).body;
    const emp = await createEmployee();

    const add = await request(app).post(`/api/m365/groups/${group.id}/members`).set(...bearer(adminToken))
      .send({ employeeId: emp.id });
    expect(add.status).toBe(200);

    const groups = await request(app).get('/api/m365/groups').set(...bearer(adminToken));
    expect(Number(groups.body.find((g) => g.id === group.id).member_count)).toBe(1);

    const members = await request(app).get(`/api/m365/groups/${group.id}/members`).set(...bearer(adminToken));
    expect(members.body.map((m) => m.id)).toContain(emp.id);
  });

  it('removing then re-adding a member reactivates the membership', async () => {
    const group = (await request(app).post('/api/m365/groups').set(...bearer(adminToken))
      .send({ name: 'Sales', type: 'SHARED_MAILBOX' })).body;
    const emp = await createEmployee();
    await request(app).post(`/api/m365/groups/${group.id}/members`).set(...bearer(adminToken)).send({ employeeId: emp.id });
    await request(app).delete(`/api/m365/groups/${group.id}/members/${emp.id}`).set(...bearer(adminToken));

    let groups = await request(app).get('/api/m365/groups').set(...bearer(adminToken));
    expect(Number(groups.body.find((g) => g.id === group.id).member_count)).toBe(0);

    await request(app).post(`/api/m365/groups/${group.id}/members`).set(...bearer(adminToken)).send({ employeeId: emp.id });
    groups = await request(app).get('/api/m365/groups').set(...bearer(adminToken));
    expect(Number(groups.body.find((g) => g.id === group.id).member_count)).toBe(1);
  });
});

describe('Access review (FR-M365-04)', () => {
  it('creates a review and records an APPROVED decision with reviewer + timestamp', async () => {
    const emp = await createEmployee();
    const review = (await request(app).post('/api/m365/access-reviews').set(...bearer(adminToken))
      .send({ employee_id: emp.id, risk_score: 42 })).body;
    expect(review.risk_score).toBe(42);

    const res = await request(app).patch(`/api/m365/access-reviews/${review.id}`).set(...bearer(adminToken))
      .send({ decision: 'APPROVED' });
    expect(res.status).toBe(200);
    expect(res.body.decision).toBe('APPROVED');
    expect(res.body.reviewer_id).toBeDefined();
    expect(res.body.reviewed_at).not.toBeNull();
  });

  it('records a FLAGGED decision', async () => {
    const emp = await createEmployee();
    const review = (await request(app).post('/api/m365/access-reviews').set(...bearer(adminToken))
      .send({ employee_id: emp.id, risk_score: 90 })).body;
    const res = await request(app).patch(`/api/m365/access-reviews/${review.id}`).set(...bearer(adminToken))
      .send({ decision: 'FLAGGED' });
    expect(res.body.decision).toBe('FLAGGED');
  });

  it('lists reviews enriched with the employee name and their access counts', async () => {
    const emp = await createEmployee();
    await request(app).post('/api/m365/licenses').set(...bearer(adminToken)).send({ employee_id: emp.id, license_type: 'E3' });
    const box = (await request(app).post('/api/m365/groups').set(...bearer(adminToken)).send({ name: 'Shared-AR', type: 'SHARED_MAILBOX' })).body;
    await request(app).post(`/api/m365/groups/${box.id}/members`).set(...bearer(adminToken)).send({ employeeId: emp.id });
    await request(app).post('/api/m365/access-reviews').set(...bearer(adminToken)).send({ employee_id: emp.id, risk_score: 50 });

    const list = (await request(app).get('/api/m365/access-reviews').set(...bearer(adminToken))).body;
    const row = list.find(r => r.employee_id === emp.id);
    expect(row.employee_name).toBe(emp.full_name);
    expect(Number(row.license_count)).toBe(1);
    expect(Number(row.mailbox_count)).toBe(1);
  });

  it('returns an access summary with a suggested risk score (shared mailbox raises it)', async () => {
    const emp = await createEmployee();
    const box = (await request(app).post('/api/m365/groups').set(...bearer(adminToken)).send({ name: 'Shared-Sum', type: 'SHARED_MAILBOX' })).body;
    await request(app).post(`/api/m365/groups/${box.id}/members`).set(...bearer(adminToken)).send({ employeeId: emp.id });

    const res = await request(app).get(`/api/m365/access-reviews/summary/${emp.id}`).set(...bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.mailbox_count).toBe(1);
    expect(res.body.suggested_risk_score).toBe(35); // 10 base + 1 mailbox * 25
  });

  it('404s an access summary for an unknown employee', async () => {
    const res = await request(app).get('/api/m365/access-reviews/summary/00000000-0000-0000-0000-000000000000').set(...bearer(adminToken));
    expect(res.status).toBe(404);
  });
});

describe('RBAC on m365 (FR-AUTH-03)', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/m365/licenses')).status).toBe(401);
  });

  it.each([['AUDITOR'], ['READ_ONLY']])('blocks license assignment (%s — needs write)', async (role) => {
    const emp = await createEmployee();
    const user = await createUser({ role });
    const res = await request(app).post('/api/m365/licenses').set(...bearer(tokenFor(user)))
      .send({ employee_id: emp.id, license_type: 'E3' });
    expect(res.status).toBe(403);
  });

  it('allows AUDITOR to read licenses', async () => {
    const auditor = await createUser({ role: 'AUDITOR' });
    const res = await request(app).get('/api/m365/licenses').set(...bearer(tokenFor(auditor)));
    expect(res.status).toBe(200);
  });
});
