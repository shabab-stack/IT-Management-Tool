import { pool } from '../../config/db.js';

export async function getMatrix() {
  const [empRows, toolRows, assignRows] = await Promise.all([
    pool.query(
      `SELECT id, full_name, email, department, job_title
         FROM employees WHERE deleted_at IS NULL AND status = 'ACTIVE'
        ORDER BY full_name`
    ),
    pool.query(
      `SELECT id, name, vendor, category, seats FROM tools WHERE is_deprecated = FALSE ORDER BY name`
    ),
    pool.query(
      // Only count seats held by current (non-offboarded) employees, so seat usage
      // matches the Tools & Apps page.
      `SELECT ta.employee_id, ta.tool_id
         FROM tool_assignments ta
         JOIN employees e ON e.id = ta.employee_id
        WHERE ta.revoked_at IS NULL AND e.deleted_at IS NULL`
    ),
  ]);

  const assigned = new Set(assignRows.rows.map(r => `${r.employee_id}:${r.tool_id}`));

  // Over-privileged: employees with more active tool assignments than avg + 1 stdev
  const countPerEmp = {};
  for (const r of assignRows.rows) {
    countPerEmp[r.employee_id] = (countPerEmp[r.employee_id] || 0) + 1;
  }
  const counts = Object.values(countPerEmp);
  const avg  = counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : 0;
  const stdev = counts.length
    ? Math.sqrt(counts.map(c => (c - avg) ** 2).reduce((a, b) => a + b, 0) / counts.length)
    : 0;
  const threshold = avg + stdev + 1;
  const overPrivileged = Object.values(countPerEmp).filter(c => c > threshold).length;

  return {
    employees:      empRows.rows,
    tools:          toolRows.rows,
    assigned:       [...assigned],
    total_permissions: assignRows.rows.length,
    over_privileged:   overPrivileged,
  };
}

export async function toggle(employeeId, toolId) {
  // Check current state
  const { rows } = await pool.query(
    `SELECT id FROM tool_assignments WHERE employee_id=$1 AND tool_id=$2 AND revoked_at IS NULL`,
    [employeeId, toolId]
  );

  if (rows.length > 0) {
    // Revoke
    await pool.query(
      `UPDATE tool_assignments SET revoked_at = NOW() WHERE employee_id=$1 AND tool_id=$2 AND revoked_at IS NULL`,
      [employeeId, toolId]
    );
    return { access: false };
  } else {
    // Grant (upsert)
    await pool.query(
      `INSERT INTO tool_assignments (employee_id, tool_id)
       VALUES ($1, $2)
       ON CONFLICT (tool_id, employee_id)
         DO UPDATE SET revoked_at = NULL, assigned_at = NOW()`,
      [employeeId, toolId]
    );
    return { access: true };
  }
}
