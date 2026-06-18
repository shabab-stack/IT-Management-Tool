import { pool } from '../../config/db.js';

export async function listLicenses() {
  const { rows } = await pool.query(`SELECT ml.*, e.full_name, e.email FROM m365_licenses ml JOIN employees e ON e.id=ml.employee_id WHERE ml.revoked_at IS NULL`);
  return rows;
}

export async function assignLicense({ employee_id, license_type }) {
  const { rows } = await pool.query(
    `INSERT INTO m365_licenses (employee_id, license_type) VALUES ($1,$2) RETURNING *`,
    [employee_id, license_type]
  );
  return rows[0];
}

export async function revokeLicense(id) {
  await pool.query(`UPDATE m365_licenses SET revoked_at=NOW() WHERE id=$1`, [id]);
}

export async function listGroups() {
  const { rows } = await pool.query(
    `SELECT g.*,
            COALESCE((SELECT count(*) FROM m365_group_members m
                       WHERE m.group_id = g.id AND m.removed_at IS NULL), 0) AS member_count
       FROM m365_groups g
      ORDER BY g.name`
  );
  return rows;
}

export async function listMembers(groupId) {
  const { rows } = await pool.query(
    `SELECT e.id, e.full_name, e.email, e.department, m.added_at
       FROM m365_group_members m
       JOIN employees e ON e.id = m.employee_id
      WHERE m.group_id = $1 AND m.removed_at IS NULL
      ORDER BY e.full_name`,
    [groupId]
  );
  return rows;
}

export async function createGroup({ name, type }) {
  const { rows } = await pool.query(`INSERT INTO m365_groups (name, type) VALUES ($1,$2) RETURNING *`, [name, type]);
  return rows[0];
}

export async function addMember(groupId, employeeId) {
  const { rows } = await pool.query(
    `INSERT INTO m365_group_members (group_id, employee_id) VALUES ($1,$2)
     ON CONFLICT (group_id, employee_id) DO UPDATE SET removed_at=NULL RETURNING *`,
    [groupId, employeeId]
  );
  return rows[0];
}

export async function removeMember(groupId, employeeId) {
  await pool.query(`UPDATE m365_group_members SET removed_at=NOW() WHERE group_id=$1 AND employee_id=$2`, [groupId, employeeId]);
}

export async function listReviews() {
  const { rows } = await pool.query(
    `SELECT ar.*,
            e.full_name  AS employee_name,
            e.department AS employee_department,
            e.email      AS employee_email,
            u.full_name  AS reviewer_name,
            (SELECT count(*) FROM m365_licenses ml WHERE ml.employee_id = ar.employee_id AND ml.revoked_at IS NULL) AS license_count,
            (SELECT count(*) FROM m365_group_members m JOIN m365_groups g ON g.id = m.group_id
              WHERE m.employee_id = ar.employee_id AND m.removed_at IS NULL AND g.type = 'GROUP') AS group_count,
            (SELECT count(*) FROM m365_group_members m JOIN m365_groups g ON g.id = m.group_id
              WHERE m.employee_id = ar.employee_id AND m.removed_at IS NULL AND g.type = 'SHARED_MAILBOX') AS mailbox_count
       FROM access_reviews ar
       JOIN employees e ON e.id = ar.employee_id
       LEFT JOIN users u ON u.id = ar.reviewer_id
      ORDER BY ar.created_at DESC`
  );
  return rows;
}

/**
 * Snapshot of an employee's M365 access plus a suggested risk score, used to pre-fill
 * a new access review. Shared-mailbox access is the main risk driver (it's the
 * "privileged" access the quarterly review is meant to certify).
 */
export async function accessSummary(employeeId) {
  const { rows: [e] } = await pool.query(`SELECT id, full_name FROM employees WHERE id=$1 AND deleted_at IS NULL`, [employeeId]);
  if (!e) { const err = new Error('Employee not found'); err.status = 404; throw err; }

  const { rows: [c] } = await pool.query(
    `SELECT
       (SELECT count(*) FROM m365_licenses ml WHERE ml.employee_id=$1 AND ml.revoked_at IS NULL) AS license_count,
       (SELECT count(*) FROM m365_group_members m JOIN m365_groups g ON g.id=m.group_id
         WHERE m.employee_id=$1 AND m.removed_at IS NULL AND g.type='GROUP') AS group_count,
       (SELECT count(*) FROM m365_group_members m JOIN m365_groups g ON g.id=m.group_id
         WHERE m.employee_id=$1 AND m.removed_at IS NULL AND g.type='SHARED_MAILBOX') AS mailbox_count`,
    [employeeId]
  );
  const license_count = Number(c.license_count), group_count = Number(c.group_count), mailbox_count = Number(c.mailbox_count);
  // Heuristic: shared mailboxes weigh most, then groups, then licenses.
  const suggested_risk_score = Math.min(100, 10 + mailbox_count * 25 + group_count * 8 + license_count * 5);
  return { employee_id: employeeId, license_count, group_count, mailbox_count, suggested_risk_score };
}

export async function createReview({ employee_id, risk_score }) {
  const { rows } = await pool.query(
    `INSERT INTO access_reviews (employee_id, risk_score) VALUES ($1,$2) RETURNING *`,
    [employee_id, risk_score]
  );
  return rows[0];
}

export async function submitReview(id, { decision }, reviewerId) {
  const { rows } = await pool.query(
    `UPDATE access_reviews SET decision=$1, reviewer_id=$2, reviewed_at=NOW() WHERE id=$3 RETURNING *`,
    [decision, reviewerId, id]
  );
  return rows[0];
}
