import { pool } from '../../config/db.js';

export async function list() {
  const { rows } = await pool.query(
    `SELECT er.*,
            e.full_name     AS employee_name,
            e.department    AS employee_department,
            e.email         AS employee_email,
            u.full_name     AS reviewer_name,
            mgr.full_name   AS manager_name
       FROM equipment_requests er
       JOIN employees e ON e.id = er.employee_id
       LEFT JOIN users u ON u.id = er.reviewed_by
       LEFT JOIN employees mgr ON mgr.id = er.forwarded_to
      ORDER BY
        CASE er.status WHEN 'PENDING' THEN 0 ELSE 1 END,
        er.created_at DESC`
  );
  return rows;
}

export async function review(id, { status, review_note }, reviewerId) {
  if (!['APPROVED', 'REJECTED'].includes(status)) {
    const e = new Error('status must be APPROVED or REJECTED'); e.status = 400; throw e;
  }
  const { rows } = await pool.query(
    `UPDATE equipment_requests
        SET status      = $1,
            reviewed_by = $2,
            review_note = $3,
            reviewed_at = NOW(),
            updated_at  = NOW()
      WHERE id = $4
  RETURNING *`,
    [status, reviewerId, review_note ?? null, id]
  );
  if (!rows[0]) { const e = new Error('Request not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function forward(requestId, managerEmployeeId) {
  const { rows: [emp] } = await pool.query(
    `SELECT id FROM employees WHERE id = $1 AND deleted_at IS NULL`,
    [managerEmployeeId]
  );
  if (!emp) { const e = new Error('Employee not found'); e.status = 404; throw e; }

  const { rows } = await pool.query(
    `UPDATE equipment_requests
        SET forwarded_to   = $1,
            forwarded_at   = NOW(),
            manager_status = 'PENDING',
            updated_at     = NOW()
      WHERE id = $2
  RETURNING *`,
    [managerEmployeeId, requestId]
  );
  if (!rows[0]) { const e = new Error('Request not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function getPendingForEmployee(employeeId) {
  const { rows } = await pool.query(
    `SELECT er.*,
            e.full_name   AS employee_name,
            e.department  AS employee_department,
            e.email       AS employee_email
       FROM equipment_requests er
       JOIN employees e ON e.id = er.employee_id
      WHERE er.forwarded_to = $1
        AND er.manager_status = 'PENDING'
      ORDER BY er.forwarded_at DESC`,
    [employeeId]
  );
  return rows;
}

export async function managerDecide(requestId, employeeId, { status, note }) {
  if (!['APPROVED', 'REJECTED'].includes(status)) {
    const e = new Error('status must be APPROVED or REJECTED'); e.status = 400; throw e;
  }
  const { rows } = await pool.query(
    `UPDATE equipment_requests
        SET manager_status      = $1,
            manager_note        = $2,
            manager_decided_at  = NOW(),
            updated_at          = NOW()
      WHERE id = $3
        AND forwarded_to = $4
        AND manager_status = 'PENDING'
  RETURNING *`,
    [status, note ?? null, requestId, employeeId]
  );
  if (!rows[0]) { const e = new Error('Request not found or already decided'); e.status = 404; throw e; }
  return rows[0];
}
