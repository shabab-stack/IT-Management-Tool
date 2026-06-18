import bcrypt from 'bcrypt';
import { pool } from '../../config/db.js';

/** Resolve the employee record that belongs to the logged-in user (matched by email). */
async function findEmployee(user) {
  const { rows } = await pool.query(
    `SELECT * FROM employees WHERE lower(email) = lower($1) AND deleted_at IS NULL LIMIT 1`,
    [user.email]
  );
  return rows[0] ?? null;
}

function requireEmployee(employee) {
  if (!employee) { const e = new Error('No employee profile is linked to your account. Contact IT.'); e.status = 400; throw e; }
  return employee;
}

function publicEmployee(e) {
  return {
    id: e.id,
    full_name: e.full_name,
    preferred_name: e.preferred_name,
    email: e.email,
    department: e.department,
    job_title: e.job_title,
    phone: e.phone,
    work_location: e.work_location,
    status: e.status,
    start_date: e.start_date,
    macos_username: e.macos_username,
  };
}

/** Everything a normal employee can see about their own IT footprint. */
export async function getPortal(user) {
  const employee = await findEmployee(user);
  if (!employee) {
    return { linked: false, employee: null, assets: [], tools: [], licenses: [], tickets: [] };
  }

  const [assets, tools, licenses, tickets] = await Promise.all([
    pool.query(
      `SELECT a.id, a.name, a.asset_type, a.subcategory, a.serial_number, a.model, a.status,
              a.condition, a.location, a.warranty_expires_at, a.assigned_to,
              aa.acknowledged_at, aa.assigned_at
         FROM assets a
         LEFT JOIN asset_assignments aa
                ON aa.asset_id = a.id AND aa.employee_id = $1 AND aa.unassigned_at IS NULL
        WHERE a.assigned_to = $1 AND a.status <> 'RETIRED'
        ORDER BY a.name`,
      [employee.id]
    ),
    pool.query(
      `SELECT t.id, t.name, t.category, t.vendor, ta.assigned_at
         FROM tool_assignments ta
         JOIN tools t ON t.id = ta.tool_id
        WHERE ta.employee_id = $1 AND ta.revoked_at IS NULL AND t.is_deprecated = FALSE
        ORDER BY t.name`,
      [employee.id]
    ),
    pool.query(
      `SELECT id, license_type, assigned_at
         FROM m365_licenses
        WHERE employee_id = $1 AND revoked_at IS NULL
        ORDER BY license_type`,
      [employee.id]
    ),
    pool.query(
      `SELECT t.id, t.title, t.description, t.priority, t.category, t.status,
              t.resolved_at, t.created_at, t.asset_id,
              COALESCE((
                SELECT count(*) FROM ticket_messages m
                 WHERE m.ticket_id = t.id AND m.is_internal = FALSE
                   AND m.author_kind = 'IT' AND m.read_at IS NULL
              ), 0) AS unread
         FROM tickets t
        WHERE t.reporter_id = $1
        ORDER BY t.created_at DESC`,
      [employee.id]
    ),
  ]);

  return {
    linked: true,
    employee: publicEmployee(employee),
    assets: assets.rows.map(a => ({ ...a, acknowledged: !!a.acknowledged_at })),
    tools: tools.rows,
    licenses: licenses.rows,
    tickets: tickets.rows.map(t => ({ ...t, unread: Number(t.unread) })),
  };
}

/** Lightweight notification feed: unread replies + warranty warnings + forwarded approvals. */
export async function getNotifications(user) {
  const employee = await findEmployee(user);
  if (!employee) return { count: 0, items: [] };

  const [replies, warranties, forwardedRequests, decidedRequests] = await Promise.all([
    pool.query(
      `SELECT t.id AS ticket_id, t.title, count(m.*) AS n, max(m.created_at) AS last_at
         FROM tickets t
         JOIN ticket_messages m ON m.ticket_id = t.id
        WHERE t.reporter_id = $1 AND m.is_internal = FALSE
          AND m.author_kind = 'IT' AND m.read_at IS NULL
        GROUP BY t.id, t.title
        ORDER BY last_at DESC`,
      [employee.id]
    ),
    pool.query(
      `SELECT id, name, warranty_expires_at
         FROM assets
        WHERE assigned_to = $1 AND status <> 'RETIRED'
          AND warranty_expires_at IS NOT NULL
          AND warranty_expires_at <= (CURRENT_DATE + INTERVAL '30 days')
          AND warranty_expires_at >= CURRENT_DATE
        ORDER BY warranty_expires_at`,
      [employee.id]
    ),
    pool.query(
      `SELECT er.id, er.item_type, e.full_name AS requester_name, er.forwarded_at
         FROM equipment_requests er
         JOIN employees e ON e.id = er.employee_id
        WHERE er.forwarded_to = $1 AND er.manager_status = 'PENDING'
        ORDER BY er.forwarded_at DESC`,
      [employee.id]
    ),
    pool.query(
      `SELECT id, item_type, status, reviewed_at
         FROM equipment_requests
        WHERE employee_id = $1
          AND status IN ('APPROVED', 'REJECTED')
          AND reviewed_at IS NOT NULL
          AND reviewed_at >= (NOW() - INTERVAL '14 days')
        ORDER BY reviewed_at DESC`,
      [employee.id]
    ),
  ]);

  const items = [
    ...forwardedRequests.rows.map(r => ({
      type: 'approval_request', request_id: r.id,
      text: `${r.requester_name} needs your approval for: ${r.item_type}`, at: r.forwarded_at,
    })),
    ...decidedRequests.rows.map(r => ({
      type: 'request_decision', request_id: r.id,
      text: `Your request for ${r.item_type} was ${r.status === 'APPROVED' ? 'approved' : 'declined'}`,
      at: r.reviewed_at,
    })),
    ...replies.rows.map(r => ({
      type: 'ticket_reply', ticket_id: r.ticket_id,
      text: `IT replied on “${r.title}”`, at: r.last_at,
    })),
    ...warranties.rows.map(w => ({
      type: 'warranty', asset_id: w.id,
      text: `Warranty for ${w.name} expires soon`, at: w.warranty_expires_at,
    })),
  ];
  return { count: items.length, items };
}

/** Requests forwarded to this employee for manager approval. */
export async function getPendingApprovals(user) {
  const employee = requireEmployee(await findEmployee(user));
  const { rows } = await pool.query(
    `SELECT er.*,
            e.full_name   AS employee_name,
            e.department  AS employee_department,
            e.email       AS employee_email
       FROM equipment_requests er
       JOIN employees e ON e.id = er.employee_id
      WHERE er.forwarded_to = $1
      ORDER BY
        CASE er.manager_status WHEN 'PENDING' THEN 0 ELSE 1 END,
        er.forwarded_at DESC`,
    [employee.id]
  );
  return rows;
}

/** Manager approves or rejects a forwarded request. */
export async function managerDecide(user, requestId, { status, note }) {
  const employee = requireEmployee(await findEmployee(user));
  const eqService = await import('../equipment-requests/service.js');
  return eqService.managerDecide(requestId, employee.id, { status, note });
}

/** Ensure the ticket belongs to the logged-in employee; returns {employee, ticket}. */
async function ownTicket(user, ticketId) {
  const employee = requireEmployee(await findEmployee(user));
  const { rows } = await pool.query(`SELECT * FROM tickets WHERE id=$1 AND reporter_id=$2`, [ticketId, employee.id]);
  if (!rows[0]) { const e = new Error('Ticket not found.'); e.status = 404; throw e; }
  return { employee, ticket: rows[0] };
}

/** The conversation an employee can see on their own ticket (public replies only). Marks IT replies read. */
export async function getTicketThread(user, ticketId) {
  const { ticket } = await ownTicket(user, ticketId);

  // Mark IT's public replies as read now that the employee is viewing them.
  await pool.query(
    `UPDATE ticket_messages SET read_at = NOW()
      WHERE ticket_id = $1 AND is_internal = FALSE AND author_kind = 'IT' AND read_at IS NULL`,
    [ticketId]
  );

  const { rows: msgs } = await pool.query(
    `SELECT m.id, m.body, m.created_at, m.author_kind, u.full_name AS author_name
       FROM ticket_messages m
       LEFT JOIN users u ON u.id = m.author_id
      WHERE m.ticket_id = $1 AND m.is_internal = FALSE
      ORDER BY m.created_at`,
    [ticketId]
  );
  const messages = msgs.map(m => ({
    id: m.id,
    body: m.body,
    created_at: m.created_at,
    author_name: m.author_kind === 'EMPLOYEE' ? 'You' : (m.author_name || 'IT Support'),
    mine: m.author_kind === 'EMPLOYEE',
  }));
  return { ticket, messages };
}

/** Employee posts a public reply on their own ticket. */
export async function replyToTicket(user, ticketId, body) {
  if (!body || !body.trim()) { const e = new Error('Message cannot be empty.'); e.status = 400; throw e; }
  await ownTicket(user, ticketId);
  const { rows } = await pool.query(
    `INSERT INTO ticket_messages (ticket_id, author_id, body, is_internal, author_kind)
     VALUES ($1,$2,$3,FALSE,'EMPLOYEE') RETURNING *`,
    [ticketId, user.id, body.trim()]
  );
  await pool.query(
    `UPDATE tickets SET status='IN_PROGRESS', updated_at=NOW()
       WHERE id=$1 AND status IN ('RESOLVED','CLOSED')`,
    [ticketId]
  );
  return rows[0];
}

/** Internal helper to create a ticket on behalf of the employee. */
async function newTicket(employee, { title, description, priority = 'MEDIUM', category, asset_id = null }) {
  if (!title || !title.trim()) { const e = new Error('A title is required.'); e.status = 400; throw e; }
  const { rows } = await pool.query(
    `INSERT INTO tickets (title, description, priority, category, reporter_id, asset_id)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [title.trim(), description ?? null, priority, category ?? null, employee.id, asset_id]
  );
  return rows[0];
}

/** Raise a generic support ticket. */
export async function createTicket(user, data) {
  const employee = requireEmployee(await findEmployee(user));
  return newTicket(employee, data);
}

/** Request equipment — goes to the equipment_requests queue, not tickets. */
export async function requestItem(user, { item_type, quantity = 1, details, urgency = 'MEDIUM' }) {
  const employee = requireEmployee(await findEmployee(user));
  if (!item_type || !item_type.trim()) {
    const e = new Error('item_type is required'); e.status = 400; throw e;
  }
  const { rows } = await pool.query(
    `INSERT INTO equipment_requests (employee_id, item_type, quantity, details, urgency)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [employee.id, item_type.trim(), quantity, details ?? null, urgency]
  );
  return rows[0];
}

/** Employee views their own equipment request history. */
export async function getMyRequests(user) {
  const employee = requireEmployee(await findEmployee(user));
  const { rows } = await pool.query(
    `SELECT er.*, u.full_name AS reviewer_name
       FROM equipment_requests er
       LEFT JOIN users u ON u.id = er.reviewed_by
      WHERE er.employee_id = $1
      ORDER BY er.created_at DESC`,
    [employee.id]
  );
  return rows;
}

// Confirm a request belongs to the logged-in employee (404 otherwise).
async function ownedRequest(user, requestId) {
  const employee = requireEmployee(await findEmployee(user));
  const { rows: [req] } = await pool.query('SELECT employee_id FROM equipment_requests WHERE id=$1', [requestId]);
  if (!req || req.employee_id !== employee.id) { const e = new Error('Request not found'); e.status = 404; throw e; }
  return req;
}

/** Employee reads the conversation on one of their own requests. */
export async function getRequestThread(user, requestId) {
  await ownedRequest(user, requestId);
  const eq = await import('../equipment-requests/service.js');
  return { messages: await eq.listMessages(requestId) };
}

/** Employee posts a message on one of their own requests. */
export async function replyToRequest(user, requestId, body) {
  await ownedRequest(user, requestId);
  const eq = await import('../equipment-requests/service.js');
  return eq.addMessage(requestId, body, user);
}

export async function getBadgeCounts(user) {
  const employee = await findEmployee(user);
  if (!employee) return { tickets: 0, requests: 0 };
  const [tickets, requests] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) FROM tickets WHERE reporter_id=$1 AND status NOT IN ('RESOLVED','CLOSED')`,
      [employee.id]
    ),
    pool.query(
      `SELECT COUNT(*) FROM equipment_requests WHERE employee_id=$1 AND status='PENDING'`,
      [employee.id]
    ),
  ]);
  return {
    tickets:  parseInt(tickets.rows[0].count),
    requests: parseInt(requests.rows[0].count),
  };
}

/** Report a problem with a specific assigned device. */
export async function reportDevice(user, assetId, { problem, details }) {
  const employee = requireEmployee(await findEmployee(user));
  const { rows } = await pool.query(
    `SELECT id, name FROM assets WHERE id=$1 AND assigned_to=$2`,
    [assetId, employee.id]
  );
  if (!rows[0]) { const e = new Error('That device is not assigned to you.'); e.status = 400; throw e; }
  const asset = rows[0];
  const priority = problem === 'Lost / Stolen' ? 'HIGH' : 'MEDIUM';
  return newTicket(employee, {
    title: `${problem || 'Issue'} — ${asset.name}`,
    description: details,
    category: 'Device Issue',
    priority,
    asset_id: asset.id,
  });
}

/** Employee acknowledges they received and accept responsibility for a device. */
export async function acknowledgeAsset(user, assetId) {
  const employee = requireEmployee(await findEmployee(user));
  const { rows } = await pool.query(
    `UPDATE asset_assignments SET acknowledged_at = NOW()
      WHERE asset_id = $1 AND employee_id = $2 AND unassigned_at IS NULL AND acknowledged_at IS NULL
      RETURNING *`,
    [assetId, employee.id]
  );
  if (!rows[0]) { const e = new Error('No pending device assignment to acknowledge.'); e.status = 400; throw e; }
  return rows[0];
}

/** Any authenticated user can change their own password. */
export async function changePassword(user, { current_password, new_password }) {
  if (!current_password || !new_password) {
    const e = new Error('current_password and new_password are required'); e.status = 400; throw e;
  }
  if (new_password.length < 8) {
    const e = new Error('New password must be at least 8 characters'); e.status = 400; throw e;
  }
  const { rows: [u] } = await pool.query('SELECT * FROM users WHERE id=$1', [user.id]);
  if (!u) { const e = new Error('User not found'); e.status = 404; throw e; }

  const valid = await bcrypt.compare(current_password, u.password_hash);
  if (!valid) { const e = new Error('Current password is incorrect'); e.status = 400; throw e; }

  const password_hash = await bcrypt.hash(new_password, 12);
  await pool.query('UPDATE users SET password_hash=$1, updated_at=NOW() WHERE id=$2', [password_hash, user.id]);
  return { ok: true };
}

/** Any authenticated user can update their own display name. */
export async function updateUser(user, { full_name }) {
  if (!full_name || !full_name.trim()) {
    const e = new Error('full_name is required'); e.status = 400; throw e;
  }
  const { rows } = await pool.query(
    `UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2 RETURNING id, full_name, email, role`,
    [full_name.trim(), user.id]
  );
  return rows[0];
}

/** IT-staff user reads their own profile fields. */
export async function getStaffProfile(user) {
  const { rows } = await pool.query(
    `SELECT id, full_name, email, role, phone, work_location, job_title FROM users WHERE id=$1`,
    [user.id]
  );
  return rows[0] ?? null;
}

/** IT-staff user updates their own profile fields (phone, work_location, job_title). */
const VALID_LOCATIONS = ['London', 'Dubai', 'Budapest', 'Lahore', 'Remote'];

export async function updateStaffProfile(user, { phone, work_location, job_title }) {
  if (work_location !== undefined && work_location !== null && work_location !== '' && !VALID_LOCATIONS.includes(work_location)) {
    const e = new Error('Invalid location'); e.status = 400; throw e;
  }
  const { rows } = await pool.query(
    `UPDATE users SET
       phone         = COALESCE($1, phone),
       work_location = $2,
       job_title     = COALESCE($3, job_title),
       updated_at    = NOW()
     WHERE id = $4
     RETURNING id, full_name, email, role, phone, work_location, job_title`,
    [phone ?? null, work_location || null, job_title ?? null, user.id]
  );
  return rows[0];
}

/** Employee updates the few profile fields they control. */

export async function updateProfile(user, { phone, preferred_name, work_location, job_title }) {
  const employee = requireEmployee(await findEmployee(user));
  if (work_location !== undefined && work_location !== null && !VALID_LOCATIONS.includes(work_location)) {
    const e = new Error('Invalid location'); e.status = 400; throw e;
  }
  const { rows } = await pool.query(
    `UPDATE employees SET
       phone          = COALESCE($1, phone),
       preferred_name = COALESCE($2, preferred_name),
       work_location  = $3,
       job_title      = COALESCE($5, job_title),
       updated_at     = NOW()
     WHERE id = $4 RETURNING *`,
    [phone ?? null, preferred_name ?? null, work_location ?? null, employee.id, job_title ?? null]
  );
  return publicEmployee(rows[0]);
}
