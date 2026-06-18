import { pool } from '../config/db.js';
import { logAudit } from './auditLog.js';

const ACTION_BY_METHOD = { POST: 'CREATE', PUT: 'UPDATE', PATCH: 'UPDATE', DELETE: 'DELETE' };

// URL suffixes that describe a specific action rather than a plain create/update.
const SUFFIX_ACTIONS = new Set([
  'assign', 'unassign', 'retire', 'restore', 'acknowledge', 'report',
  'deprecate', 'unlock', 'invite', 'members', 'messages', 'requests', 'access-reviews',
]);

// Prefixes that are just containers — the real entity is the next path segment.
const CONTAINER_PREFIXES = new Set(['me', 'm365']);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Entity name → DB table name (for fetching before state)
const ENTITY_TABLE = {
  employee:    'employees',
  asset:       'assets',
  ticket:      'tickets',
  tool:        'tools',
  user:        'users',
  subscription:'subscriptions',
  lifecycle:   'lifecycle_events',
};

// Fields to EXCLUDE from before/after snapshots (noise or sensitive)
const SKIP_FIELDS = new Set(['password_hash', 'setup_token_hash', 'setup_token_expires']);

function sanitise(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!SKIP_FIELDS.has(k)) out[k] = v;
  }
  return out;
}

async function fetchRow(table, id) {
  try {
    const { rows } = await pool.query(`SELECT * FROM ${table} WHERE id = $1`, [id]);
    return rows[0] ? sanitise(rows[0]) : null;
  } catch {
    return null;
  }
}

/**
 * Logs every successful mutating request (POST/PATCH/PUT/DELETE) to the audit log,
 * now capturing before & after state snapshots for UPDATE/DELETE operations.
 */
export function auditTrail(req, res, next) {
  if (!ACTION_BY_METHOD[req.method]) return next();

  const path = req.originalUrl.split('?')[0];
  // /api/lifecycle logs its own meaningful ONBOARD/OFFBOARD audit entries in the service.
  if (path.startsWith('/api/auth') || path.startsWith('/api/public') || path.startsWith('/api/lifecycle')) return next();

  // Capture the JSON response payload (= after state for creates/updates).
  let payload;
  const origJson = res.json.bind(res);
  res.json = (body) => { payload = body; return origJson(body); };

  // Determine entity + ID from the URL right now (before the handler runs).
  const parts = path.replace(/^\/api\//, '').split('/').filter(Boolean);
  if (parts.length === 0) { next(); return; }

  let i = 0;
  if (CONTAINER_PREFIXES.has(parts[0]) && parts[1]) i = 1;
  const rawEntity = (parts[i] || 'unknown').replace(/s$/, '');  // employees -> employee

  let action = ACTION_BY_METHOD[req.method];
  const last = parts[parts.length - 1];
  if (SUFFIX_ACTIONS.has(last)) {
    action = last.toUpperCase().replace(/-/g, '_');
  }

  const idFromPath = parts.find(p => UUID_RE.test(p)) ?? null;
  const table = ENTITY_TABLE[rawEntity] ?? null;

  // For updates & deletes, fetch the before-state now (before the handler mutates it).
  let beforePromise = Promise.resolve(null);
  if (idFromPath && table && (req.method === 'PATCH' || req.method === 'PUT' || req.method === 'DELETE')) {
    beforePromise = fetchRow(table, idFromPath);
  }

  res.on('finish', async () => {
    if (res.statusCode < 200 || res.statusCode >= 300) return;

    try {
      const before = await beforePromise;

      // After state: prefer the response payload; fall back to re-fetching the row.
      let after = null;
      if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
        after = sanitise(payload);
      } else if (idFromPath && table && req.method !== 'DELETE') {
        after = await fetchRow(table, idFromPath);
      }

      const entityId = idFromPath || (payload && payload.id) || null;

      await logAudit({
        userId:   req.user?.id ?? null,
        action,
        entity:   rawEntity,
        entityId: entityId ? String(entityId) : null,
        before,
        after,
        ip:       req.ip,
      });
    } catch (err) {
      console.error('Audit trail failed:', err.message);
    }
  });

  next();
}
