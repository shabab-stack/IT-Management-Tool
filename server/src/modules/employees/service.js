import { pool } from '../../config/db.js';

export async function list() {
  const { rows } = await pool.query(`SELECT * FROM employees WHERE deleted_at IS NULL ORDER BY full_name`);
  return rows;
}

export async function getById(id) {
  const { rows } = await pool.query(`SELECT * FROM employees WHERE id=$1 AND deleted_at IS NULL`, [id]);
  if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function history(id) {
  const [tickets, assets, audit] = await Promise.all([
    pool.query(`SELECT id, title, status, created_at FROM tickets WHERE reporter_id=$1 ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT a.id, a.name, aa.assigned_at, aa.unassigned_at FROM asset_assignments aa JOIN assets a ON a.id=aa.asset_id WHERE aa.employee_id=$1 ORDER BY aa.assigned_at DESC`, [id]),
    pool.query(`SELECT action, entity, created_at FROM audit_logs WHERE entity_id=$1 ORDER BY created_at DESC LIMIT 100`, [id]),
  ]);
  return { tickets: tickets.rows, assets: assets.rows, audit: audit.rows };
}

export async function create(data) {
  const { full_name, email, department, macos_username } = data;
  const { rows } = await pool.query(
    `INSERT INTO employees (full_name, email, department, macos_username) VALUES ($1,$2,$3,$4) RETURNING *`,
    [full_name, email.toLowerCase(), department, macos_username]
  );
  return rows[0];
}

export async function update(id, data) {
  const { full_name, email, department, status, macos_username } = data;
  const { rows } = await pool.query(
    `UPDATE employees SET full_name=COALESCE($1,full_name), email=COALESCE($2,email), department=COALESCE($3,department),
     status=COALESCE($4,status), macos_username=COALESCE($5,macos_username), updated_at=NOW()
     WHERE id=$6 AND deleted_at IS NULL RETURNING *`,
    [full_name, email, department, status, macos_username, id]
  );
  if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function softDelete(id) {
  // Retain for 2 years (GDPR — FR-EMP-05); a scheduled job purges after that
  await pool.query(`UPDATE employees SET deleted_at=NOW(), status='OFFBOARDED', updated_at=NOW() WHERE id=$1 AND deleted_at IS NULL`, [id]);
}

export async function bulkImport(rows) {
  const results = [];
  for (const row of rows) {
    try { results.push({ ok: true, data: await create(row) }); }
    catch (err) { results.push({ ok: false, email: row.email, error: err.message }); }
  }
  return results;
}
