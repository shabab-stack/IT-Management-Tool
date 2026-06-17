import { pool } from '../../config/db.js';
import { sendMail, agreementEmail } from '../../services/email.js';

export async function list() {
  const { rows } = await pool.query(`SELECT * FROM assets ORDER BY name`);
  return rows;
}

export async function getById(id) {
  const { rows } = await pool.query(`SELECT * FROM assets WHERE id=$1`, [id]);
  if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }
  return rows[0];
}

/** Full custody trail for an asset: every assignment, newest first. */
export async function history(assetId) {
  await getById(assetId); // 404 if the asset doesn't exist
  const { rows } = await pool.query(
    `SELECT aa.id, aa.employee_id, aa.assigned_at, aa.unassigned_at, aa.acknowledged_at, aa.note,
            e.full_name   AS employee_name,
            e.department  AS employee_department,
            e.email       AS employee_email
       FROM asset_assignments aa
       LEFT JOIN employees e ON e.id = aa.employee_id
      WHERE aa.asset_id = $1
      ORDER BY aa.assigned_at DESC`,
    [assetId]
  );
  return rows;
}

export async function create(data) {
  const { name, asset_type, subcategory, serial_number, model, condition, location, purchase_date, purchase_cost, warranty_expires_at, purchased_by } = data;
  const { rows } = await pool.query(
    `INSERT INTO assets (name, asset_type, subcategory, serial_number, model, condition, location, purchase_date, purchase_cost, warranty_expires_at, purchased_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [name, asset_type, subcategory, serial_number, model, condition, location, purchase_date, purchase_cost, warranty_expires_at, purchased_by]
  );
  return rows[0];
}

export async function update(id, data) {
  const before = await getById(id);
  const { name, asset_type, serial_number, model, condition, location, status,
          purchase_date, purchase_cost, warranty_expires_at, purchased_by, subcategory } = data;
  const { rows } = await pool.query(
    `UPDATE assets SET
       name=COALESCE($1,name),
       asset_type=COALESCE($2,asset_type),
       serial_number=COALESCE($3,serial_number),
       model=COALESCE($4,model),
       condition=COALESCE($5,condition),
       location=COALESCE($6,location),
       status=COALESCE($7,status),
       purchase_date=COALESCE($8,purchase_date),
       purchase_cost=COALESCE($9,purchase_cost),
       warranty_expires_at=COALESCE($10,warranty_expires_at),
       purchased_by=COALESCE($11,purchased_by),
       subcategory=COALESCE($12,subcategory),
       updated_at=NOW()
     WHERE id=$13 RETURNING *`,
    [name, asset_type, serial_number, model, condition, location, status,
     purchase_date, purchase_cost, warranty_expires_at, purchased_by, subcategory, id]
  );
  return rows[0];
}

export async function assign(assetId, employeeId, actorId) {
  const before = await getById(assetId);
  // FR-ASSET-03: RETIRED is terminal — a retired asset must be restored before reuse.
  if (before.status === 'RETIRED') {
    const e = new Error('Cannot assign a retired asset. Restore it first.'); e.status = 400; throw e;
  }
  // Close previous open assignment
  await pool.query(`UPDATE asset_assignments SET unassigned_at=NOW() WHERE asset_id=$1 AND unassigned_at IS NULL`, [assetId]);
  const { rows: [aa] } = await pool.query(
    `INSERT INTO asset_assignments (asset_id, employee_id) VALUES ($1,$2) RETURNING *`,
    [assetId, employeeId]
  );
  const { rows } = await pool.query(
    `UPDATE assets SET assigned_to=$1, status='ASSIGNED', updated_at=NOW() WHERE id=$2 RETURNING *`,
    [employeeId, assetId]
  );

  // Fetch employee for email
  const { rows: [emp] } = await pool.query(
    `SELECT full_name, email FROM employees WHERE id=$1`,
    [employeeId]
  );
  if (emp?.email) {
    const deviceUrl = `${process.env.CLIENT_URL ?? 'http://localhost:5173'}/device/${assetId}`;
    sendMail({
      to: emp.email,
      subject: `Equipment Assignment — ${rows[0].name}`,
      html: agreementEmail({ employee: emp, asset: rows[0], assignedAt: aa.assigned_at, deviceUrl }),
    }).catch(err => console.error('Email send failed:', err.message));
  }

  return rows[0];
}

export async function unassign(assetId, actorId) {
  const before = await getById(assetId);
  // Close the active assignment record
  await pool.query(`UPDATE asset_assignments SET unassigned_at=NOW() WHERE asset_id=$1 AND unassigned_at IS NULL`, [assetId]);
  // Return the device to the available pool
  const { rows } = await pool.query(
    `UPDATE assets SET assigned_to=NULL, status='AVAILABLE', updated_at=NOW() WHERE id=$1 RETURNING *`,
    [assetId]
  );
  return rows[0];
}

export async function retire(id, actorId) {
  const before = await getById(id);
  // If currently assigned, release it from the employee (close the active assignment record).
  // We keep assigned_to on the asset so the UI can show who last held it ("auto-removed on retire").
  if (before.assigned_to) {
    await pool.query(`UPDATE asset_assignments SET unassigned_at=NOW() WHERE asset_id=$1 AND unassigned_at IS NULL`, [id]);
  }
  const { rows } = await pool.query(
    `UPDATE assets SET status='RETIRED', retired_at=NOW(), updated_at=NOW() WHERE id=$1 RETURNING *`,
    [id]
  );
  return rows[0];
}

export async function restore(id, actorId) {
  const before = await getById(id);
  if (before.status !== 'RETIRED') {
    const e = new Error('Asset is not retired.'); e.status = 400; throw e;
  }
  // Comes back into the available pool, unassigned
  const { rows } = await pool.query(
    `UPDATE assets SET status='AVAILABLE', retired_at=NULL, assigned_to=NULL, updated_at=NOW() WHERE id=$1 RETURNING *`,
    [id]
  );
  return rows[0];
}

// Send an asset for repair. It comes out of service: released from its holder
// (the active assignment is closed) and parked in REPAIR until it returns.
export async function repair(id, actorId) {
  const before = await getById(id);
  if (before.status === 'RETIRED') {
    const e = new Error('Cannot send a retired asset for repair. Restore it first.'); e.status = 400; throw e;
  }
  if (before.assigned_to) {
    await pool.query(`UPDATE asset_assignments SET unassigned_at=NOW() WHERE asset_id=$1 AND unassigned_at IS NULL`, [id]);
  }
  const { rows } = await pool.query(
    `UPDATE assets SET status='REPAIR', assigned_to=NULL, updated_at=NOW() WHERE id=$1 RETURNING *`,
    [id]
  );
  return rows[0];
}

// Bring a repaired asset back into the available pool.
export async function returnFromRepair(id, actorId) {
  const before = await getById(id);
  if (before.status !== 'REPAIR') {
    const e = new Error('Asset is not in repair.'); e.status = 400; throw e;
  }
  const { rows } = await pool.query(
    `UPDATE assets SET status='AVAILABLE', updated_at=NOW() WHERE id=$1 RETURNING *`,
    [id]
  );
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
