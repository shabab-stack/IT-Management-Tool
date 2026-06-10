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
  const { rows } = await pool.query(`SELECT * FROM access_reviews ORDER BY created_at DESC`);
  return rows;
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
