import { pool } from '../../config/db.js';
import { sendMail, ticketReplyEmail } from '../../services/email.js';
import { slaDeadline } from './sla.js';
import { canTransition } from './status.js';

function kindForRole(role) {
  if (!role) return 'SYSTEM';
  return role === 'READ_ONLY' ? 'EMPLOYEE' : 'IT';
}

export async function list() {
  const { rows } = await pool.query(
    `SELECT t.*,
            u.full_name  AS assignee_name,
            e.full_name  AS reporter_name,
            -- "new for IT": employee messages that arrived after IT's last reply
            (SELECT COUNT(*) FROM ticket_messages m
              WHERE m.ticket_id = t.id
                AND m.author_kind = 'EMPLOYEE'
                AND m.created_at > COALESCE(
                      (SELECT MAX(m2.created_at) FROM ticket_messages m2
                        WHERE m2.ticket_id = t.id AND m2.author_kind = 'IT'),
                      '-infinity'::timestamptz)
            ) AS unread
     FROM tickets t
     LEFT JOIN users     u ON u.id = t.assignee_id
     LEFT JOIN employees e ON e.id = t.reporter_id
     ORDER BY t.created_at DESC`
  );
  return rows.map(r => ({ ...r, unread: Number(r.unread) }));
}

export async function getById(id) {
  const { rows } = await pool.query(`SELECT * FROM tickets WHERE id=$1`, [id]);
  if (!rows[0]) { const e = new Error('Not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function messages(ticketId, user) {
  const showInternal = ['IT_ADMIN', 'IT_MANAGER'].includes(user.role);
  const { rows } = await pool.query(
    `SELECT m.*, u.full_name AS author_name
       FROM ticket_messages m
       LEFT JOIN users u ON u.id = m.author_id
      WHERE m.ticket_id=$1 ${showInternal ? '' : 'AND m.is_internal=FALSE'}
      ORDER BY m.created_at`,
    [ticketId]
  );
  return rows;
}

export async function create(data, user) {
  const { title, description, priority = 'MEDIUM', category, reporter_id, assignee_id } = data;
  const deadline = slaDeadline(priority);
  const { rows } = await pool.query(
    `INSERT INTO tickets (title, description, priority, category, reporter_id, assignee_id, sla_deadline)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [title, description, priority, category, reporter_id, assignee_id, deadline]
  );
  return rows[0];
}

export async function update(id, data, user) {
  const { status, assignee_id, priority } = data;
  // FR-TKT-03: validate the status transition against the ticket's current state.
  if (status) {
    const current = await getById(id); // throws 404 if the ticket is missing
    if (!canTransition(current.status, status)) {
      const e = new Error(`Illegal status transition: ${current.status} → ${status}`);
      e.status = 400;
      throw e;
    }
  }
  const now = new Date();
  const resolvedAt = status === 'RESOLVED' ? now : null;
  const closedAt   = status === 'CLOSED'   ? now : null;
  const { rows } = await pool.query(
    `UPDATE tickets SET status=COALESCE($1,status), assignee_id=COALESCE($2,assignee_id),
     priority=COALESCE($3,priority), resolved_at=COALESCE($4,resolved_at), closed_at=COALESCE($5,closed_at), updated_at=NOW()
     WHERE id=$6 RETURNING *`,
    [status, assignee_id, priority, resolvedAt, closedAt, id]
  );
  return rows[0];
}

export async function addMessage(ticketId, { body, is_internal = false }, user) {
  const author_kind = kindForRole(user.role);
  const { rows } = await pool.query(
    `INSERT INTO ticket_messages (ticket_id, author_id, body, is_internal, author_kind)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [ticketId, user.id, body, is_internal, author_kind]
  );

  // Notify the employee by email when IT posts a public (non-internal) reply.
  if (!is_internal && author_kind === 'IT') {
    const { rows: [info] } = await pool.query(
      `SELECT t.title, e.full_name, e.email
         FROM tickets t JOIN employees e ON e.id = t.reporter_id
        WHERE t.id = $1`,
      [ticketId]
    );
    if (info?.email) {
      const portalUrl = `${process.env.CLIENT_URL ?? 'http://localhost:5173'}/my`;
      sendMail({
        to: info.email,
        subject: `New reply on your ticket — ${info.title}`,
        html: ticketReplyEmail({ employee: info, ticket: info, message: body, portalUrl }),
      }).catch(err => console.error('Ticket reply email failed:', err.message));
    }
  }

  return rows[0];
}
