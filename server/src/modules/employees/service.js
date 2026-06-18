import { pool } from '../../config/db.js';
import { inviteEmployee } from '../auth/service.js';

export async function list(req) {
  // ?offboarded=true returns soft-deleted (offboarded) employees; default is active.
  const offboarded = req?.query?.offboarded === 'true';
  const { rows } = await pool.query(
    `SELECT e.*,
            COALESCE(array_agg(ta.tool_id) FILTER (WHERE ta.revoked_at IS NULL), '{}') AS tool_ids
       FROM employees e
       LEFT JOIN tool_assignments ta ON ta.employee_id = e.id
      WHERE e.deleted_at IS ${offboarded ? 'NOT NULL' : 'NULL'}
      GROUP BY e.id
      ORDER BY e.first_name, e.last_name, e.full_name`
  );
  return rows;
}

export async function getById(id) {
  const { rows } = await pool.query(
    `SELECT e.*,
            COALESCE(array_agg(ta.tool_id) FILTER (WHERE ta.revoked_at IS NULL), '{}') AS tool_ids
       FROM employees e
       LEFT JOIN tool_assignments ta ON ta.employee_id = e.id
      WHERE e.id=$1 AND e.deleted_at IS NULL
      GROUP BY e.id`,
    [id]
  );
  if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function history(id) {
  const [tickets, assets, tools, audit] = await Promise.all([
    pool.query(`SELECT id, title, status, created_at FROM tickets WHERE reporter_id=$1 ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT a.id, a.name, a.asset_type, aa.assigned_at, aa.unassigned_at FROM asset_assignments aa JOIN assets a ON a.id=aa.asset_id WHERE aa.employee_id=$1 ORDER BY aa.assigned_at DESC`, [id]),
    pool.query(`SELECT t.id, t.name, ta.assigned_at, ta.revoked_at FROM tool_assignments ta JOIN tools t ON t.id=ta.tool_id WHERE ta.employee_id=$1 ORDER BY ta.assigned_at DESC`, [id]),
    pool.query(`SELECT action, entity, created_at FROM audit_logs WHERE entity_id=$1 ORDER BY created_at DESC LIMIT 100`, [id]),
  ]);
  return { tickets: tickets.rows, assets: assets.rows, tools: tools.rows, audit: audit.rows };
}

// Trim text fields (empty -> null) so values don't differ only by stray whitespace.
const clean = (v) => { if (typeof v !== 'string') return v; const s = v.trim(); return s === '' ? null : s; };

export async function create(data) {
  const first_name = clean(data.first_name), last_name = clean(data.last_name);
  const department = clean(data.department), job_title = clean(data.job_title), macos_username = clean(data.macos_username);
  const email = data.email, start_date = data.start_date;
  const full_name = `${first_name ?? ''} ${last_name ?? ''}`.trim() || email;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // New hires start INACTIVE — they become ACTIVE when onboarded via Lifecycle.
    const { rows } = await client.query(
      `INSERT INTO employees (full_name, first_name, last_name, email, department, job_title, macos_username, start_date, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'INACTIVE') RETURNING *`,
      [full_name, first_name, last_name, email.toLowerCase(), department, job_title, macos_username, start_date || null]
    );
    const emp = rows[0];

    // Assign tools immediately if provided
    if (Array.isArray(data.tool_ids) && data.tool_ids.length > 0) {
      for (const toolId of data.tool_ids) {
        await client.query(
          `INSERT INTO tool_assignments (tool_id, employee_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
          [toolId, emp.id]
        );
      }
    }

    await client.query('COMMIT');

    // Fire-and-forget: send portal invite email. Never block employee creation on email failure.
    inviteEmployee(emp.id).catch(err => console.error('Auto-invite failed:', err.message));

    return emp;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function update(id, data) {
  const first_name = clean(data.first_name), last_name = clean(data.last_name);
  const department = clean(data.department), job_title = clean(data.job_title);
  const macos_username = clean(data.macos_username), work_location = clean(data.work_location);
  const full_name = clean(data.full_name), email = data.email, status = data.status, start_date = data.start_date;
  const computed_full = first_name != null && last_name != null
    ? `${first_name} ${last_name}`.trim()
    : full_name ?? null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `UPDATE employees SET
         full_name       = COALESCE($1, full_name),
         first_name      = COALESCE($2, first_name),
         last_name       = COALESCE($3, last_name),
         email           = COALESCE($4, email),
         department      = COALESCE($5, department),
         job_title       = COALESCE($6, job_title),
         status          = COALESCE($7, status),
         macos_username  = COALESCE($8, macos_username),
         start_date      = COALESCE($9, start_date),
         work_location   = COALESCE($10, work_location),
         updated_at      = NOW()
       WHERE id=$11 AND deleted_at IS NULL RETURNING *`,
      [computed_full, first_name, last_name, email, department, job_title, status, macos_username, start_date || null, work_location ?? null, id]
    );
    if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }

    // Reconcile tool assignments when an explicit list is provided.
    if (Array.isArray(data.tool_ids)) {
      const wanted = data.tool_ids;
      // Revoke tools no longer selected
      await client.query(
        `UPDATE tool_assignments SET revoked_at = NOW()
          WHERE employee_id = $1 AND revoked_at IS NULL
            AND NOT (tool_id = ANY($2::uuid[]))`,
        [id, wanted]
      );
      // Add / re-activate selected tools
      for (const toolId of wanted) {
        await client.query(
          `INSERT INTO tool_assignments (tool_id, employee_id) VALUES ($1,$2)
           ON CONFLICT (tool_id, employee_id) DO UPDATE SET revoked_at = NULL`,
          [toolId, id]
        );
      }
    }

    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function softDelete(id) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE employees SET deleted_at=NOW(), status='OFFBOARDED', updated_at=NOW() WHERE id=$1 AND deleted_at IS NULL`,
      [id]
    );
    // Return any (non-retired) devices they held to the available pool.
    await client.query(
      `UPDATE assets SET assigned_to=NULL, status='AVAILABLE', updated_at=NOW()
        WHERE assigned_to=$1 AND status <> 'RETIRED'`,
      [id]
    );
    await client.query(
      `UPDATE asset_assignments SET unassigned_at=NOW() WHERE employee_id=$1 AND unassigned_at IS NULL`,
      [id]
    );
    // De-provision access so they stop occupying SaaS seats / licenses.
    await client.query(`UPDATE tool_assignments SET revoked_at=NOW() WHERE employee_id=$1 AND revoked_at IS NULL`, [id]);
    await client.query(`UPDATE m365_licenses SET revoked_at=NOW() WHERE employee_id=$1 AND revoked_at IS NULL`, [id]);
    await client.query(`UPDATE m365_group_members SET removed_at=NOW() WHERE employee_id=$1 AND removed_at IS NULL`, [id]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return { ok: true };
}

export async function bulkImport(rows) {
  const results = [];
  for (const row of rows) {
    try { results.push({ ok: true, data: await create(row) }); }
    catch (err) { results.push({ ok: false, email: row.email, error: err.message }); }
  }
  return results;
}
