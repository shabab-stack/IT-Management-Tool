/**
 * Unit tests for the RBAC authorize() middleware (FR-AUTH-03).
 * Pure — no DB, no HTTP. Exercises the central permission map directly.
 */
import { authorize } from '../rbac.js';

// Drive the middleware with a fake req/res/next and report the outcome.
function run(role, requiredPerms) {
  const req = { user: role ? { role } : undefined };
  let statusCode = 200;
  let allowed = false;
  const res = {
    status(code) { statusCode = code; return this; },
    json() { return this; },
  };
  const next = () => { allowed = true; };
  authorize(...requiredPerms)(req, res, next);
  return { allowed, statusCode };
}

describe('authorize() permission matrix', () => {
  const cases = [
    // role,        perm,            allowed?
    ['IT_ADMIN',    'read',          true],
    ['IT_ADMIN',    'write',         true],
    ['IT_ADMIN',    'delete',        true],
    ['IT_ADMIN',    'manage_users',  true],
    ['IT_ADMIN',    'audit',         true],
    ['IT_MANAGER',  'write',         true],
    ['IT_MANAGER',  'delete',        true],
    ['IT_MANAGER',  'audit',         true],
    ['IT_MANAGER',  'manage_users',  false],
    ['AUDITOR',     'read',          true],
    ['AUDITOR',     'audit',         true],
    ['AUDITOR',     'write',         false],
    ['AUDITOR',     'delete',        false],
    ['READ_ONLY',   'read',          true],
    ['READ_ONLY',   'write',         false],
    ['READ_ONLY',   'audit',         false],
  ];

  it.each(cases)('%s requesting %s → allowed=%s', (role, perm, expected) => {
    const { allowed, statusCode } = run(role, [perm]);
    expect(allowed).toBe(expected);
    if (!expected) expect(statusCode).toBe(403);
  });

  it('requires ALL listed permissions (AND semantics)', () => {
    expect(run('IT_MANAGER', ['write', 'manage_users']).allowed).toBe(false); // lacks manage_users
    expect(run('IT_ADMIN', ['write', 'manage_users']).allowed).toBe(true);
  });

  it('denies when the role is unknown or missing', () => {
    expect(run('GHOST', ['read'])).toEqual({ allowed: false, statusCode: 403 });
    expect(run(undefined, ['read'])).toEqual({ allowed: false, statusCode: 403 });
  });
});
