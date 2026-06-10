import { pool } from '../../config/db.js';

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

  // Assign assets
  for (const assetId of asset_ids) {
    await pool.query(`UPDATE assets SET assigned_to=$1, status='ASSIGNED', updated_at=NOW() WHERE id=$2`, [employee_id, assetId]);
    await pool.query(`INSERT INTO asset_assignments (asset_id, employee_id) VALUES ($1,$2)`, [assetId, employee_id]);
  }

  // Assign tools
  for (const toolId of tool_ids) {
    await pool.query(
      `INSERT INTO tool_assignments (tool_id, employee_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [toolId, employee_id]
    );
  }

  await appendEvent(employee_id, 'ONBOARDING_COMPLETE', { asset_ids, tool_ids }, actorId);
  return { ok: true };
}

export async function offboard({ employee_id }, actorId) {
  await appendEvent(employee_id, 'OFFBOARDING_STARTED', {}, actorId);

  // Revoke all tool access
  await pool.query(`UPDATE tool_assignments SET revoked_at=NOW() WHERE employee_id=$1 AND revoked_at IS NULL`, [employee_id]);

  // Revoke M365 licenses
  await pool.query(`UPDATE m365_licenses SET revoked_at=NOW() WHERE employee_id=$1 AND revoked_at IS NULL`, [employee_id]);

  // Unassign assets
  await pool.query(`UPDATE assets SET assigned_to=NULL, status='AVAILABLE', updated_at=NOW() WHERE assigned_to=$1`, [employee_id]);
  await pool.query(`UPDATE asset_assignments SET unassigned_at=NOW() WHERE employee_id=$1 AND unassigned_at IS NULL`, [employee_id]);

  // Soft-delete employee
  await pool.query(`UPDATE employees SET deleted_at=NOW(), status='OFFBOARDED', updated_at=NOW() WHERE id=$1`, [employee_id]);

  await appendEvent(employee_id, 'OFFBOARDING_COMPLETE', {}, actorId);
  return { ok: true };
}
