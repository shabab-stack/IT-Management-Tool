import { pool } from '../../config/db.js';
import { assign as assignAsset } from '../assets/service.js';
import { logAudit } from '../../middleware/auditLog.js';

async function employeeName(id) {
  const { rows: [e] } = await pool.query('SELECT full_name FROM employees WHERE id=$1', [id]);
  return e?.full_name ?? null;
}

async function appendEvent(employeeId, eventType, payload, actorId) {
  // FR-LC-03: append-only, no updates/deletes allowed on lifecycle_events
  await pool.query(
    `INSERT INTO lifecycle_events (employee_id, event_type, payload, actor_id) VALUES ($1,$2,$3,$4)`,
    [employeeId, eventType, JSON.stringify(payload), actorId]
  );
}

export async function listEvents() {
  const { rows } = await pool.query(`
    SELECT le.*,
           e.full_name   AS employee_name,
           e.email       AS employee_email,
           e.department  AS employee_department,
           e.job_title   AS employee_job_title,
           u.full_name   AS actor_name,
           u.email       AS actor_email
      FROM lifecycle_events le
      LEFT JOIN employees e ON e.id = le.employee_id
      LEFT JOIN users     u ON u.id = le.actor_id
     ORDER BY le.created_at DESC`);
  return rows;
}

export async function onboard({ employee_id, asset_ids = [], tool_ids = [] }, actorId) {
  await appendEvent(employee_id, 'ONBOARDING_STARTED', { asset_ids, tool_ids }, actorId);

  // Assign assets — reuse assets/service.assign() so the agreement email fires automatically
  for (const assetId of asset_ids) {
    await assignAsset(assetId, employee_id, actorId);
  }

  // Assign tools
  for (const toolId of tool_ids) {
    await pool.query(
      `INSERT INTO tool_assignments (tool_id, employee_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [toolId, employee_id]
    );
  }

  // Onboarding activates the employee (new hires are created INACTIVE).
  await pool.query(`UPDATE employees SET status='ACTIVE', updated_at=NOW() WHERE id=$1`, [employee_id]);

  await appendEvent(employee_id, 'ONBOARDING_COMPLETE', { asset_ids, tool_ids }, actorId);

  await logAudit({
    userId: actorId, action: 'ONBOARD', entity: 'employee', entityId: employee_id,
    after: { employee: await employeeName(employee_id), devices_assigned: asset_ids.length, tools_assigned: tool_ids.length },
  }).catch(err => console.error('Onboard audit failed:', err.message));

  return { ok: true };
}

export async function offboard({ employee_id }, actorId) {
  await appendEvent(employee_id, 'OFFBOARDING_STARTED', {}, actorId);

  // Revoke all tool access
  await pool.query(`UPDATE tool_assignments SET revoked_at=NOW() WHERE employee_id=$1 AND revoked_at IS NULL`, [employee_id]);

  // Revoke M365 licenses
  await pool.query(`UPDATE m365_licenses SET revoked_at=NOW() WHERE employee_id=$1 AND revoked_at IS NULL`, [employee_id]);

  // Remove M365 group memberships and shared-mailbox permissions
  // (both live in m365_group_members; SHARED_MAILBOX groups = mailbox access).
  await pool.query(`UPDATE m365_group_members SET removed_at=NOW() WHERE employee_id=$1 AND removed_at IS NULL`, [employee_id]);

  // Unassign assets
  await pool.query(`UPDATE assets SET assigned_to=NULL, status='AVAILABLE', updated_at=NOW() WHERE assigned_to=$1`, [employee_id]);
  await pool.query(`UPDATE asset_assignments SET unassigned_at=NOW() WHERE employee_id=$1 AND unassigned_at IS NULL`, [employee_id]);

  // Deactivate the matching IT staff login (if this person could sign in here).
  // users <-> employees are linked only by their unique email, so match on that.
  const { rows: [deactivated] } = await pool.query(
    `UPDATE users u
        SET is_active=FALSE, updated_at=NOW()
       FROM employees e
      WHERE e.id=$1 AND u.email=e.email AND u.is_active=TRUE
      RETURNING u.id`,
    [employee_id]
  );
  // Revoke their refresh tokens so any active session can't be silently renewed
  if (deactivated) {
    await pool.query(`UPDATE refresh_tokens SET revoked=TRUE WHERE user_id=$1 AND revoked=FALSE`, [deactivated.id]);
  }

  // Soft-delete employee
  await pool.query(`UPDATE employees SET deleted_at=NOW(), status='OFFBOARDED', updated_at=NOW() WHERE id=$1`, [employee_id]);

  await appendEvent(employee_id, 'OFFBOARDING_COMPLETE', {}, actorId);

  await logAudit({
    userId: actorId, action: 'OFFBOARD', entity: 'employee', entityId: employee_id,
    after: { employee: await employeeName(employee_id), access_revoked: true },
  }).catch(err => console.error('Offboard audit failed:', err.message));

  return { ok: true };
}
