// Shared helpers for integration tests.
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { pool } from '../src/config/db.js';

// Every table that tests write to, child tables first. TRUNCATE ... CASCADE keeps
// each test isolated by wiping state between runs.
const TABLES = [
  'audit_logs',
  'auth_events',
  'refresh_tokens',
  'ticket_messages',
  'tickets',
  'asset_assignments',
  'assets',
  'tool_assignments',
  'tools',
  'm365_group_members',
  'm365_groups',
  'm365_licenses',
  'access_reviews',
  'lifecycle_events',
  'employees',
  'users',
];

/** Wipe all domain tables so each test starts from a clean slate. */
export async function resetDb() {
  await pool.query(`TRUNCATE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`);
}

/**
 * Insert a user directly (bypassing the API) so tests can arrange preconditions.
 * Returns the created row including id.
 */
export async function createUser({
  email = `user-${Date.now()}-${Math.random().toString(36).slice(2)}@it.local`,
  password = 'Password123!',
  full_name = 'Test User',
  role = 'IT_ADMIN',
  is_active = true,
} = {}) {
  const password_hash = await bcrypt.hash(password, 10);
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role, is_active)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, email, full_name, role, is_active`,
    [email.toLowerCase(), password_hash, full_name, role, is_active]
  );
  return { ...rows[0], password };
}

/** Mint a valid access token the way the auth service does, for RBAC tests. */
export function tokenFor(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );
}

/** Convenience: Authorization header value for a user (or a freshly created one). */
export function authHeader(token) {
  return `Bearer ${token}`;
}

export { pool };
