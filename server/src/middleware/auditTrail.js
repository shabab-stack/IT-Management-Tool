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

/**
 * Logs every successful mutating request (POST/PATCH/PUT/DELETE) to the audit log,
 * giving full coverage of creations, edits and deletes across all modules.
 * Skips /auth and /public (auth events are logged explicitly; public is unauthenticated).
 */
export function auditTrail(req, res, next) {
  if (!ACTION_BY_METHOD[req.method]) return next();

  const path = req.originalUrl.split('?')[0];
  if (path.startsWith('/api/auth') || path.startsWith('/api/public')) return next();

  // Capture the JSON response so we can read a created resource's id.
  let payload;
  const origJson = res.json.bind(res);
  res.json = (body) => { payload = body; return origJson(body); };

  res.on('finish', () => {
    if (res.statusCode < 200 || res.statusCode >= 300) return; // only successful mutations

    const parts = path.replace(/^\/api\//, '').split('/').filter(Boolean);
    if (parts.length === 0) return;

    let i = 0;
    if (CONTAINER_PREFIXES.has(parts[0]) && parts[1]) i = 1;
    let entity = (parts[i] || 'unknown').replace(/s$/, '');   // employees -> employee

    let action = ACTION_BY_METHOD[req.method];
    const last = parts[parts.length - 1];
    if (SUFFIX_ACTIONS.has(last)) {
      action = last.toUpperCase().replace(/-/g, '_');
    }

    // entity id: first uuid-looking segment in the path, else the created resource's id
    const idFromPath = parts.find(p => UUID_RE.test(p));
    const entityId = idFromPath || (payload && payload.id) || null;

    logAudit({
      userId: req.user?.id ?? null,
      action,
      entity,
      entityId: entityId ? String(entityId) : null,
      ip: req.ip,
    }).catch(err => console.error('Audit trail failed:', err.message));
  });

  next();
}
