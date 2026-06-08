import { pool } from '../../config/db.js';
import { logAudit } from '../../middleware/auditLog.js';

export async function list() {
  const { rows } = await pool.query(`SELECT * FROM assets ORDER BY name`);
  return rows;
}

export async function getById(id) {
  const { rows } = await pool.query(`SELECT * FROM assets WHERE id=$1`, [id]);
  if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function create(data) {
  const { name, asset_type, serial_number, model, condition, location, purchase_date, purchase_cost, warranty_expires_at } = data;
  const { rows } = await pool.query(
    `INSERT INTO assets (name, asset_type, serial_number, model, condition, location, purchase_date, purchase_cost, warranty_expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [name, asset_type, serial_number, model, condition, location, purchase_date, purchase_cost, warranty_expires_at]
  );
  return rows[0];
}

export async function update(id, data) {
  const before = await getById(id);
  const { name, condition, location, status, warranty_expires_at } = data;
  const { rows } = await pool.query(
    `UPDATE assets SET name=COALESCE($1,name), condition=COALESCE($2,condition), location=COALESCE($3,location),
     status=COALESCE($4,status), warranty_expires_at=COALESCE($5,warranty_expires_at), updated_at=NOW()
     WHERE id=$6 RETURNING *`,
    [name, condition, location, status, warranty_expires_at, id]
  );
  await logAudit({ userId: null, action: 'UPDATE', entity: 'asset', entityId: id, before, after: rows[0] });
  return rows[0];
}

export async function assign(assetId, employeeId, actorId) {
  const before = await getById(assetId);
  // Close previous open assignment
  await pool.query(`UPDATE asset_assignments SET unassigned_at=NOW() WHERE asset_id=$1 AND unassigned_at IS NULL`, [assetId]);
  await pool.query(`INSERT INTO asset_assignments (asset_id, employee_id) VALUES ($1,$2)`, [assetId, employeeId]);
  const { rows } = await pool.query(`UPDATE assets SET assigned_to=$1, status='ASSIGNED', updated_at=NOW() WHERE id=$2 RETURNING *`, [employeeId, assetId]);
  await logAudit({ userId: actorId, action: 'ASSIGN', entity: 'asset', entityId: assetId, before, after: rows[0] });
  return rows[0];
}

export async function retire(id, actorId) {
  const before = await getById(id);
  const { rows } = await pool.query(`UPDATE assets SET status='RETIRED', retired_at=NOW(), updated_at=NOW() WHERE id=$1 RETURNING *`, [id]);
  await logAudit({ userId: actorId, action: 'RETIRE', entity: 'asset', entityId: id, before, after: rows[0] });
  return rows[0];
}

export async function bulkImport(rows) {
  const results = [];
  for (const row of rows) {
    try { results.push({ ok: true, data: await create(row) }); }
    catch (err) { results.push({ ok: false, serial: row.serial_number, error: err.message }); }
  }
  return results;
}

export async function costByLocation() {
  const { rows } = await pool.query(
    `SELECT location, COUNT(*) AS count, SUM(purchase_cost) AS total_cost FROM assets GROUP BY location ORDER BY total_cost DESC NULLS LAST`
  );
  return rows;
}
