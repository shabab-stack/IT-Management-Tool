import { pool } from '../../config/db.js';

export async function list({ from, to, actor_id, entity, action, limit = 100, offset = 0 }) {
  const conditions = [];
  const params = [];

  if (from)     { params.push(from);     conditions.push(`created_at >= $${params.length}`); }
  if (to)       { params.push(to);       conditions.push(`created_at <= $${params.length}`); }
  if (actor_id) { params.push(actor_id); conditions.push(`actor_id = $${params.length}`); }
  if (entity)   { params.push(entity);   conditions.push(`entity = $${params.length}`); }
  if (action)   { params.push(action);   conditions.push(`action = $${params.length}`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(parseInt(limit), parseInt(offset));

  const { rows } = await pool.query(
    `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return rows;
}
