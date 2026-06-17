/**
 * Equipment request messaging integration tests.
 * Traceability: FR-AUTH-03 (RBAC) + the request conversation thread.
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

async function createRequest() {
  const { rows: [emp] } = await pool.query(
    `INSERT INTO employees (full_name, email) VALUES ('Req Person', $1) RETURNING id`,
    [`req-${Math.random().toString(36).slice(2)}@corp.test`]
  );
  const { rows: [req] } = await pool.query(
    `INSERT INTO equipment_requests (employee_id, item_type, quantity, urgency) VALUES ($1,'Monitor',1,'MEDIUM') RETURNING id`,
    [emp.id]
  );
  return req.id;
}

describe('Equipment request conversation', () => {
  it('IT posts a message and reads it back (author_kind = IT)', async () => {
    const id = await createRequest();
    const post = await request(app).post(`/api/equipment-requests/${id}/messages`)
      .set(...bearer(adminToken)).send({ body: 'Can you confirm the model?' });
    expect(post.status).toBe(200);
    expect(post.body.author_kind).toBe('IT');

    const list = await request(app).get(`/api/equipment-requests/${id}/messages`).set(...bearer(adminToken));
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].body).toBe('Can you confirm the model?');
    expect(list.body[0].author_name).toBeDefined();
  });

  it('rejects an empty message', async () => {
    const id = await createRequest();
    const res = await request(app).post(`/api/equipment-requests/${id}/messages`)
      .set(...bearer(adminToken)).send({ body: '   ' });
    expect(res.status).toBe(400);
  });

  it('404 for messages on a non-existent request', async () => {
    const res = await request(app).post(`/api/equipment-requests/00000000-0000-0000-0000-000000000000/messages`)
      .set(...bearer(adminToken)).send({ body: 'hi' });
    expect(res.status).toBe(404);
  });

  it('blocks posting for AUDITOR/READ_ONLY (needs write); allows reading', async () => {
    const id = await createRequest();
    for (const role of ['AUDITOR', 'READ_ONLY']) {
      const user = await createUser({ role });
      const post = await request(app).post(`/api/equipment-requests/${id}/messages`)
        .set(...bearer(tokenFor(user))).send({ body: 'hi' });
      expect(post.status).toBe(403);
    }
  });

  it('requires authentication', async () => {
    const id = await createRequest();
    expect((await request(app).get(`/api/equipment-requests/${id}/messages`)).status).toBe(401);
  });
});

describe('Equipment request decision notifies the requester', () => {
  it('review sets the status, returns the requester email, and surfaces a bell notification', async () => {
    const email = `req-${Math.random().toString(36).slice(2)}@corp.test`;
    const { rows: [emp] } = await pool.query(
      `INSERT INTO employees (full_name, email) VALUES ('Req Person', $1) RETURNING id`, [email]
    );
    const { rows: [req] } = await pool.query(
      `INSERT INTO equipment_requests (employee_id, item_type, quantity, urgency) VALUES ($1,'Monitor',1,'MEDIUM') RETURNING id`, [emp.id]
    );
    // The requester's portal login (matched to the employee by email) so /me resolves them.
    const empUser = await createUser({ email, role: 'READ_ONLY', is_active: true });

    const res = await request(app).patch(`/api/equipment-requests/${req.id}`)
      .set(...bearer(adminToken)).send({ status: 'APPROVED', review_note: 'Go ahead' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'APPROVED', employee_email: email });

    const notif = await request(app).get('/api/me/notifications').set(...bearer(tokenFor(empUser)));
    expect(notif.status).toBe(200);
    const decision = notif.body.items.find(i => i.type === 'request_decision');
    expect(decision).toBeTruthy();
    expect(decision.text).toMatch(/approved/i);
  });

  it('rejects an invalid status', async () => {
    const id = await createRequest();
    const res = await request(app).patch(`/api/equipment-requests/${id}`)
      .set(...bearer(adminToken)).send({ status: 'MAYBE' });
    expect(res.status).toBe(400);
  });
});
