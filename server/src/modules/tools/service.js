import { pool } from '../../config/db.js';

export async function list() {
  const { rows } = await pool.query(
    `SELECT t.*,
            -- A seat is "occupied" only by a current (non-offboarded) employee.
            COALESCE((SELECT count(*) FROM tool_assignments ta
                        JOIN employees e ON e.id = ta.employee_id
                       WHERE ta.tool_id = t.id AND ta.revoked_at IS NULL AND e.deleted_at IS NULL), 0) AS used,
            COALESCE((SELECT json_agg(json_build_object('id', e.id, 'name', e.full_name) ORDER BY e.full_name)
                        FROM tool_assignments ta
                        JOIN employees e ON e.id = ta.employee_id
                       WHERE ta.tool_id = t.id AND ta.revoked_at IS NULL AND e.deleted_at IS NULL), '[]') AS members
       FROM tools t
      ORDER BY t.name`
  );
  return rows.map(r => ({ ...r, used: Number(r.used) }));
}

export async function getById(id) {
  const { rows } = await pool.query(`SELECT * FROM tools WHERE id=$1`, [id]);
  if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function create(data) {
  const { name, category, vendor, monthly_cost, renewal_date, seats, plan, admin_email, billing_cycle } = data;
  const { rows } = await pool.query(
    `INSERT INTO tools (name, category, vendor, monthly_cost, renewal_date, seats, plan, admin_email, billing_cycle)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [name, category, vendor, monthly_cost, renewal_date, seats || null, plan || null, admin_email || null, billing_cycle || 'MONTHLY']
  );
  return rows[0];
}

export async function update(id, data) {
  const { name, category, vendor, monthly_cost, renewal_date, seats, plan, admin_email, billing_cycle } = data;
  const { rows } = await pool.query(
    `UPDATE tools SET name=COALESCE($1,name), category=COALESCE($2,category), vendor=COALESCE($3,vendor),
     monthly_cost=COALESCE($4,monthly_cost), renewal_date=COALESCE($5,renewal_date),
     seats=COALESCE($6,seats), plan=COALESCE($7,plan),
     admin_email=COALESCE($8,admin_email), billing_cycle=COALESCE($9,billing_cycle),
     updated_at=NOW()
     WHERE id=$10 RETURNING *`,
    [name, category, vendor, monthly_cost, renewal_date, seats || null, plan || null, admin_email || null, billing_cycle || null, id]
  );
  return rows[0];
}

export async function remove(id) {
  // Permanently delete the tool; tool_assignments cascade-delete via FK.
  const { rowCount } = await pool.query(`DELETE FROM tools WHERE id=$1`, [id]);
  if (!rowCount) { const e = new Error('Not found'); e.status = 404; throw e; }
  return { ok: true };
}

export async function deprecate(id) {
  // Mark deprecated and revoke all active assignments (FR-TOOL-05)
  await pool.query(`UPDATE tools SET is_deprecated=TRUE, updated_at=NOW() WHERE id=$1`, [id]);
  await pool.query(`UPDATE tool_assignments SET revoked_at=NOW() WHERE tool_id=$1 AND revoked_at IS NULL`, [id]);
}

export async function assignUser(toolId, employeeId) {
  // Enforce seat limit when seats are defined (re-activating an existing member is always allowed).
  const { rows: [tool] } = await pool.query(`SELECT seats FROM tools WHERE id=$1`, [toolId]);
  if (tool?.seats != null) {
    const { rows: [{ used }] } = await pool.query(
      `SELECT count(*) AS used FROM tool_assignments WHERE tool_id=$1 AND revoked_at IS NULL`, [toolId]);
    const { rows: [existing] } = await pool.query(
      `SELECT 1 FROM tool_assignments WHERE tool_id=$1 AND employee_id=$2 AND revoked_at IS NULL`, [toolId, employeeId]);
    if (!existing && Number(used) >= tool.seats) {
      const e = new Error(`No seats available — all ${tool.seats} seats are in use.`); e.status = 400; throw e;
    }
  }
  const { rows } = await pool.query(
    `INSERT INTO tool_assignments (tool_id, employee_id) VALUES ($1,$2)
     ON CONFLICT (tool_id, employee_id) DO UPDATE SET revoked_at=NULL RETURNING *`,
    [toolId, employeeId]
  );
  return rows[0];
}

export async function revokeUser(toolId, employeeId) {
  await pool.query(`UPDATE tool_assignments SET revoked_at=NOW() WHERE tool_id=$1 AND employee_id=$2`, [toolId, employeeId]);
}
