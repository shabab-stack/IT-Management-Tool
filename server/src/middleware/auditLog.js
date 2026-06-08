import { pool } from '../config/db.js';

export async function logAudit({ userId, action, entity, entityId, before = null, after = null, ip }) {
  await pool.query(
    `INSERT INTO audit_logs (actor_id, action, entity, entity_id, before_state, after_state, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, action, entity, entityId, JSON.stringify(before), JSON.stringify(after), ip]
  );
}
