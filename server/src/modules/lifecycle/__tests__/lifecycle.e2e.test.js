/**
 * End-to-end employee lifecycle flow.
 *
 * Walks a single employee through the complete lifecycle the way an IT operator
 * would drive it through the API, and asserts the side effects at each stage:
 *
 *   1. Onboard      — create employee, assign an asset + a tool seat, grant an
 *                     M365 license, add them to a security group and a shared
 *                     mailbox (FR-LC-01, FR-ASSET, FR-TOOL, FR-M365).
 *   2. Operate      — raise a support ticket and work it OPEN → IN_PROGRESS →
 *                     RESOLVED (FR-TKT).
 *   3. Verify state — dashboard KPIs and CSV exports reflect the active employee.
 *   4. Offboard     — POST /lifecycle/offboard and confirm EVERYTHING is revoked:
 *                     asset returned, tool revoked, license revoked, group +
 *                     shared-mailbox memberships cleared, employee OFFBOARDED.
 *   5. Audit        — every important mutation produced an audit_logs row.
 *   6. Reporting    — KPIs/exports no longer count the offboarded employee.
 *
 * Traceability: FR-LC-01/02, FR-ASSET, FR-TOOL, FR-M365-01/02, FR-TKT, FR-AUDIT.
 */
import request from 'supertest';
import app from '../../../app.js';
import { pool, resetDb, createUser, tokenFor } from '../../../../tests/helpers.js';

let adminToken;
const bearer = (t) => ['Authorization', `Bearer ${t}`];
const ok = (res) => {
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`${res.req.method} ${res.req.path} -> ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return res.body;
};

beforeEach(async () => {
  await resetDb();
  adminToken = tokenFor(await createUser({ role: 'IT_ADMIN', full_name: 'Ops Admin' }));
});
afterAll(() => pool.end());

describe('Employee lifecycle — full end-to-end flow', () => {
  it('onboards, operates, then offboards with every access revoked and logged', async () => {
    const api = () => request(app);

    // ---------------------------------------------------------------- ONBOARD
    // Employee record.
    const emp = ok(await api().post('/api/employees').set(...bearer(adminToken)).send({
      full_name: 'Dana Rivera',
      email: 'dana.rivera@corp.test',
      department: 'Finance',
      job_title: 'Analyst',
    }));
    expect(emp.id).toBeTruthy();
    expect(emp.status).toBe('INACTIVE'); // new hires start inactive until onboarded

    // Company asset + a SaaS tool to assign during onboarding.
    const asset = ok(await api().post('/api/assets').set(...bearer(adminToken)).send({
      name: 'MacBook Pro 14', asset_type: 'Laptop', serial_number: `SN-${Date.now()}`,
      location: 'HQ', purchase_cost: 2200,
    }));
    const tool = ok(await api().post('/api/tools').set(...bearer(adminToken)).send({
      name: 'Figma', category: 'Design', vendor: 'Figma Inc', monthly_cost: 15, seats: 5,
    }));

    // Drive onboarding through the lifecycle endpoint (assigns asset + tool, logs events).
    ok(await api().post('/api/lifecycle/onboard').set(...bearer(adminToken)).send({
      employee_id: emp.id, asset_ids: [asset.id], tool_ids: [tool.id],
    }));

    // Onboarding activates the employee.
    {
      const { rows: [e] } = await pool.query('SELECT status FROM employees WHERE id=$1', [emp.id]);
      expect(e.status).toBe('ACTIVE');
    }

    // M365: license + a security group + a shared mailbox, with the employee in both.
    const license = ok(await api().post('/api/m365/licenses').set(...bearer(adminToken)).send({
      employee_id: emp.id, license_type: 'E5',
    }));
    const group = ok(await api().post('/api/m365/groups').set(...bearer(adminToken)).send({
      name: 'Finance-Team', type: 'GROUP',
    }));
    const mailbox = ok(await api().post('/api/m365/groups').set(...bearer(adminToken)).send({
      name: 'finance-shared', type: 'SHARED_MAILBOX',
    }));
    ok(await api().post(`/api/m365/groups/${group.id}/members`).set(...bearer(adminToken)).send({ employeeId: emp.id }));
    ok(await api().post(`/api/m365/groups/${mailbox.id}/members`).set(...bearer(adminToken)).send({ employeeId: emp.id }));

    // Onboarding side effects are in place.
    {
      const { rows: [a] } = await pool.query('SELECT status, assigned_to FROM assets WHERE id=$1', [asset.id]);
      expect(a.status).toBe('ASSIGNED');
      expect(a.assigned_to).toBe(emp.id);

      const { rows: tools } = await pool.query('SELECT 1 FROM tool_assignments WHERE tool_id=$1 AND employee_id=$2 AND revoked_at IS NULL', [tool.id, emp.id]);
      expect(tools).toHaveLength(1);

      const { rows: lic } = await pool.query('SELECT 1 FROM m365_licenses WHERE id=$1 AND revoked_at IS NULL', [license.id]);
      expect(lic).toHaveLength(1);

      const groupMembers = ok(await api().get(`/api/m365/groups/${group.id}/members`).set(...bearer(adminToken)));
      const mailboxMembers = ok(await api().get(`/api/m365/groups/${mailbox.id}/members`).set(...bearer(adminToken)));
      expect(groupMembers.map(m => m.id)).toContain(emp.id);
      expect(mailboxMembers.map(m => m.id)).toContain(emp.id);
    }

    // ---------------------------------------------------------------- OPERATE
    // Employee raises a ticket; IT works it through to RESOLVED.
    const ticket = ok(await api().post('/api/tickets').set(...bearer(adminToken)).send({
      title: 'Laptop runs hot', description: 'Fans spin constantly', priority: 'HIGH',
      category: 'Hardware', reporter_id: emp.id,
    }));
    expect(ticket.status).toBe('OPEN');
    ok(await api().patch(`/api/tickets/${ticket.id}`).set(...bearer(adminToken)).send({ status: 'IN_PROGRESS' }));
    const resolved = ok(await api().patch(`/api/tickets/${ticket.id}`).set(...bearer(adminToken)).send({ status: 'RESOLVED' }));
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.resolved_at).toBeTruthy();

    // ------------------------------------------------ KPIs / EXPORTS (active)
    {
      const kpis = ok(await api().get('/api/dashboard/kpis').set(...bearer(adminToken)));
      expect(kpis.active_employees).toBe(1);
      expect(kpis.active_assets).toBe(1);
      expect(kpis.active_licenses).toBe(1);
      // The ticket is RESOLVED, so it should NOT count as open.
      expect(kpis.open_tickets).toBe(0);

      const empCsv = await api().get('/api/dashboard/export/employees').set(...bearer(adminToken));
      expect(empCsv.text).toContain('dana.rivera@corp.test');
      const assetCsv = await api().get('/api/dashboard/export/assets').set(...bearer(adminToken));
      expect(assetCsv.text).toContain('MacBook Pro 14');
    }

    // ---------------------------------------------------------------- OFFBOARD
    ok(await api().post('/api/lifecycle/offboard').set(...bearer(adminToken)).send({ employee_id: emp.id }));

    // Asset returned to the pool.
    {
      const { rows: [a] } = await pool.query('SELECT status, assigned_to FROM assets WHERE id=$1', [asset.id]);
      expect(a.status).toBe('AVAILABLE');
      expect(a.assigned_to).toBeNull();
    }
    // Tool access revoked.
    {
      const { rows } = await pool.query('SELECT 1 FROM tool_assignments WHERE employee_id=$1 AND revoked_at IS NULL', [emp.id]);
      expect(rows).toHaveLength(0);
    }
    // License revoked.
    {
      const { rows } = await pool.query('SELECT 1 FROM m365_licenses WHERE employee_id=$1 AND revoked_at IS NULL', [emp.id]);
      expect(rows).toHaveLength(0);
    }
    // Security-group membership cleared.
    {
      const members = ok(await api().get(`/api/m365/groups/${group.id}/members`).set(...bearer(adminToken)));
      expect(members.map(m => m.id)).not.toContain(emp.id);
    }
    // Shared-mailbox permission removed.
    {
      const members = ok(await api().get(`/api/m365/groups/${mailbox.id}/members`).set(...bearer(adminToken)));
      expect(members.map(m => m.id)).not.toContain(emp.id);
    }
    // Employee status updated + soft-deleted.
    {
      const { rows: [e] } = await pool.query('SELECT status, deleted_at FROM employees WHERE id=$1', [emp.id]);
      expect(e.status).toBe('OFFBOARDED');
      expect(e.deleted_at).not.toBeNull();
    }
    // Lifecycle events recorded (append-only), and the onboarding event captures
    // which asset/tool were assigned — this is the audit trail for the in-transaction
    // assignment that doesn't go through the HTTP /assets/:id/assign endpoint.
    {
      const { rows } = await pool.query('SELECT event_type, payload FROM lifecycle_events WHERE employee_id=$1 ORDER BY created_at', [emp.id]);
      const types = rows.map(r => r.event_type);
      expect(types).toEqual(expect.arrayContaining([
        'ONBOARDING_STARTED', 'ONBOARDING_COMPLETE', 'OFFBOARDING_STARTED', 'OFFBOARDING_COMPLETE',
      ]));
      const started = rows.find(r => r.event_type === 'ONBOARDING_STARTED');
      expect(started.payload.asset_ids).toContain(asset.id);
      expect(started.payload.tool_ids).toContain(tool.id);
    }

    // ------------------------------------------------------------------ AUDIT
    // Every important mutation produced an audit row (via the auditTrail middleware).
    {
      const audit = ok(await api().get('/api/audit?limit=200').set(...bearer(adminToken)));
      const seen = audit.map(a => `${a.entity}:${a.action}`);
      expect(seen).toEqual(expect.arrayContaining([
        'employee:CREATE',     // employee created
        'asset:CREATE',        // asset created
        'tool:CREATE',         // tool created
        'lifecycle:CREATE',    // onboard + offboard both hit /lifecycle
        'license:CREATE',      // M365 license granted
        'group:CREATE',        // M365 group / shared mailbox created
        'group:MEMBERS',       // employee added to group / shared mailbox
        'ticket:CREATE',       // ticket raised
        'ticket:UPDATE',       // ticket worked
      ]));
      // Offboard itself is audited.
      expect(seen.filter(s => s === 'lifecycle:CREATE').length).toBeGreaterThanOrEqual(2);
    }

    // ----------------------------------------------- KPIs / EXPORTS (post-offboard)
    {
      const kpis = ok(await api().get('/api/dashboard/kpis').set(...bearer(adminToken)));
      expect(kpis.active_employees).toBe(0);
      expect(kpis.active_assets).toBe(1);     // asset returns to the pool, still active inventory
      expect(kpis.active_licenses).toBe(0);   // revoked

      const empCsv = await api().get('/api/dashboard/export/employees').set(...bearer(adminToken));
      expect(empCsv.text).not.toContain('dana.rivera@corp.test');  // soft-deleted, excluded from export
    }
  });
});
