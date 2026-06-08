import { pool } from '../../config/db.js';

export async function list() {
  const { rows } = await pool.query(`SELECT * FROM tools ORDER BY name`);
  return rows;
}

export async function getById(id) {
  const { rows } = await pool.query(`SELECT * FROM tools WHERE id=$1`, [id]);
  if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function create(data) {
  const { name, category, vendor, monthly_cost, renewal_date } = data;
  const { rows } = await pool.query(
    `INSERT INTO tools (name, category, vendor, monthly_cost, renewal_date) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [name, category, vendor, monthly_cost, renewal_date]
  );
  return rows[0];
}

export async function update(id, data) {
  const { name, category, vendor, monthly_cost, renewal_date } = data;
  const { rows } = await pool.query(
    `UPDATE tools SET name=COALESCE($1,name), category=COALESCE($2,category), vendor=COALESCE($3,vendor),
     monthly_cost=COALESCE($4,monthly_cost), renewal_date=COALESCE($5,renewal_date), updated_at=NOW()
     WHERE id=$6 RETURNING *`,
    [name, category, vendor, monthly_cost, renewal_date, id]
  );
  return rows[0];
}

export async function deprecate(id) {
  // Mark deprecated and revoke all active assignments (FR-TOOL-05)
  await pool.query(`UPDATE tools SET is_deprecated=TRUE, updated_at=NOW() WHERE id=$1`, [id]);
  await pool.query(`UPDATE tool_assignments SET revoked_at=NOW() WHERE tool_id=$1 AND revoked_at IS NULL`, [id]);
}

export async function assignUser(toolId, employeeId) {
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
