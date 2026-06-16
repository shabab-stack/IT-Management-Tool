/**
 * Support ticket integration tests.
 * Traceability: FR-TKT-01 (any user creates), FR-TKT-03 (status flow),
 * FR-TKT-04 (internal vs public messages), FR-TKT-06 (SLA deadline),
 * FR-AUTH-03 (RBAC).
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

async function createEmployee() {
  const { rows } = await pool.query(
    `INSERT INTO employees (full_name, email) VALUES ($1,$2) RETURNING *`,
    ['Reporter', `rep-${Math.random().toString(36).slice(2)}@corp.test`]
  );
  return rows[0];
}

async function createTicket(token, body = {}) {
  const res = await request(app)
    .post('/api/tickets')
    .set(...bearer(token))
    .send({ title: 'Laptop wont boot', priority: 'MEDIUM', ...body });
  return res;
}

describe('Ticket creation (FR-TKT-01, FR-TKT-06)', () => {
  it('any authenticated user — including READ_ONLY — can create a ticket', async () => {
    const ro = await createUser({ role: 'READ_ONLY' });
    const res = await createTicket(tokenFor(ro), { title: 'Need access' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('OPEN');
  });

  it('sets the SLA deadline from priority (CRITICAL = 4h)', async () => {
    const res = await createTicket(adminToken, { priority: 'CRITICAL' });
    expect(res.status).toBe(200);
    const deadlineMs = new Date(res.body.sla_deadline).getTime();
    const expected = Date.now() + 4 * 60 * 60 * 1000;
    // within 1 minute of the expected 4-hour window
    expect(Math.abs(deadlineMs - expected)).toBeLessThan(60 * 1000);
  });

  it('defaults to a 24h SLA for MEDIUM priority', async () => {
    const res = await createTicket(adminToken, { priority: 'MEDIUM' });
    const hours = (new Date(res.body.sla_deadline).getTime() - Date.now()) / 3.6e6;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThan(24.1);
  });
});

describe('Status flow (FR-TKT-03)', () => {
  it('sets resolved_at when moved to RESOLVED', async () => {
    const t = (await createTicket(adminToken)).body;
    const res = await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'RESOLVED' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('RESOLVED');
    expect(res.body.resolved_at).not.toBeNull();
  });

  it('sets closed_at when moved to CLOSED (via RESOLVED)', async () => {
    const t = (await createTicket(adminToken)).body;
    await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'RESOLVED' });
    const res = await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'CLOSED' });
    expect(res.body.status).toBe('CLOSED');
    expect(res.body.closed_at).not.toBeNull();
  });

  it('walks the full happy path Open→In Progress→Pending→Resolved→Closed', async () => {
    const t = (await createTicket(adminToken)).body;
    for (const status of ['IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED']) {
      const res = await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe(status);
    }
  });

  it('rejects an illegal status jump OPEN→CLOSED (transition validation)', async () => {
    const t = (await createTicket(adminToken)).body;
    const res = await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'CLOSED' });
    expect(res.status).toBe(400);
  });

  it('reopens a CLOSED ticket back to OPEN, but not directly to another state', async () => {
    const t = (await createTicket(adminToken)).body;
    await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'RESOLVED' });
    await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'CLOSED' });

    // Reopen → OPEN is allowed
    const reopen = await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'OPEN' });
    expect(reopen.status).toBe(200);
    expect(reopen.body.status).toBe('OPEN');
  });

  it('does not allow a CLOSED ticket to jump straight to PENDING (must reopen first)', async () => {
    const t = (await createTicket(adminToken)).body;
    await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'RESOLVED' });
    await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'CLOSED' });
    const res = await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(adminToken)).send({ status: 'PENDING' });
    expect(res.status).toBe(400);
  });
});

describe('Threaded messages — internal vs public (FR-TKT-04)', () => {
  async function seedTicketWithMessages() {
    const t = (await createTicket(adminToken, { reporter_id: (await createEmployee()).id })).body;
    await request(app).post(`/api/tickets/${t.id}/messages`).set(...bearer(adminToken)).send({ body: 'public reply' });
    await request(app).post(`/api/tickets/${t.id}/messages`).set(...bearer(adminToken)).send({ body: 'staff note', is_internal: true });
    return t;
  }

  it('hides internal messages from non-staff (READ_ONLY) and AUDITOR', async () => {
    const t = await seedTicketWithMessages();
    for (const role of ['READ_ONLY', 'AUDITOR']) {
      const user = await createUser({ role });
      const res = await request(app).get(`/api/tickets/${t.id}/messages`).set(...bearer(tokenFor(user)));
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].is_internal).toBe(false);
    }
  });

  it('shows internal messages to IT_ADMIN and IT_MANAGER', async () => {
    const t = await seedTicketWithMessages();
    for (const role of ['IT_ADMIN', 'IT_MANAGER']) {
      const user = await createUser({ role });
      const res = await request(app).get(`/api/tickets/${t.id}/messages`).set(...bearer(tokenFor(user)));
      expect(res.body).toHaveLength(2);
    }
  });

  it('stamps author_kind from the poster role (READ_ONLY→EMPLOYEE, IT_ADMIN→IT)', async () => {
    const t = (await createTicket(adminToken)).body;
    const emp = await createUser({ role: 'READ_ONLY' });
    const empMsg = await request(app).post(`/api/tickets/${t.id}/messages`).set(...bearer(tokenFor(emp))).send({ body: 'hi' });
    const itMsg = await request(app).post(`/api/tickets/${t.id}/messages`).set(...bearer(adminToken)).send({ body: 'on it' });
    expect(empMsg.body.author_kind).toBe('EMPLOYEE');
    expect(itMsg.body.author_kind).toBe('IT');
  });
});

describe('RBAC on tickets (FR-AUTH-03)', () => {
  it('requires authentication', async () => {
    expect((await request(app).get('/api/tickets')).status).toBe(401);
  });

  it.each([['AUDITOR'], ['READ_ONLY']])('blocks update (%s — needs write)', async (role) => {
    const t = (await createTicket(adminToken)).body;
    const user = await createUser({ role });
    const res = await request(app).patch(`/api/tickets/${t.id}`).set(...bearer(tokenFor(user))).send({ status: 'CLOSED' });
    expect(res.status).toBe(403);
  });
});
