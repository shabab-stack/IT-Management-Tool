import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { pool } from '../../config/db.js';

const MAX_FAILED = 5;
const ACCESS_TTL = '15m';
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function issueAccess(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET, { expiresIn: ACCESS_TTL });
}

async function issueRefresh(userId, family) {
  const raw = crypto.randomBytes(64).toString('hex');
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family, expires_at) VALUES ($1, $2, $3, $4)`,
    [userId, hashToken(raw), family, expiresAt]
  );
  return raw;
}

export async function login(email, password, ip, userAgent) {
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
  const user = rows[0];

  // Identical error for missing user vs wrong password (no enumeration — FR-AUTH-05 tricky logic)
  const DUMMY_HASH = '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ012345';
  const validPassword = user ? await bcrypt.compare(password, user.password_hash) : await bcrypt.compare(password, DUMMY_HASH);

  if (!user || !validPassword || !user.is_active) {
    if (user) {
      const attempts = user.failed_attempts + 1;
      const lock = attempts >= MAX_FAILED ? new Date(Date.now() + 30 * 60 * 1000) : null;
      await pool.query('UPDATE users SET failed_attempts=$1, locked_until=$2 WHERE id=$3', [attempts, lock, user.id]);
      await pool.query(`INSERT INTO auth_events (user_id, event_type, ip_address, user_agent) VALUES ($1,$2,$3,$4)`,
        [user.id, attempts >= MAX_FAILED ? 'LOCKED' : 'FAILED_LOGIN', ip, userAgent]);
    } else {
      await pool.query(`INSERT INTO auth_events (event_type, ip_address, user_agent) VALUES ($1,$2,$3)`, ['FAILED_LOGIN', ip, userAgent]);
    }
    const err = new Error('Invalid credentials'); err.status = 401; throw err;
  }

  if (user.locked_until && user.locked_until > new Date()) {
    const err = new Error('Account locked'); err.status = 403; throw err;
  }

  await pool.query('UPDATE users SET failed_attempts=0, locked_until=NULL WHERE id=$1', [user.id]);
  await pool.query(`INSERT INTO auth_events (user_id, event_type, ip_address, user_agent) VALUES ($1,'LOGIN',$2,$3)`, [user.id, ip, userAgent]);

  const family = crypto.randomUUID();
  const accessToken = issueAccess(user);
  const refreshToken = await issueRefresh(user.id, family);
  return { accessToken, refreshToken };
}

export async function refresh(rawToken) {
  if (!rawToken) { const e = new Error('No refresh token'); e.status = 401; throw e; }
  const hash = hashToken(rawToken);
  const { rows } = await pool.query('SELECT * FROM refresh_tokens WHERE token_hash=$1', [hash]);
  const stored = rows[0];

  if (!stored || stored.revoked || stored.expires_at < new Date()) {
    // Possible token theft — revoke entire family
    if (stored) await pool.query('UPDATE refresh_tokens SET revoked=TRUE WHERE family=$1', [stored.family]);
    const e = new Error('Invalid refresh token'); e.status = 401; throw e;
  }

  await pool.query('UPDATE refresh_tokens SET revoked=TRUE WHERE id=$1', [stored.id]);
  const { rows: userRows } = await pool.query('SELECT * FROM users WHERE id=$1', [stored.user_id]);
  const user = userRows[0];

  const accessToken = issueAccess(user);
  const refreshToken = await issueRefresh(user.id, stored.family);
  return { accessToken, refreshToken };
}

export async function logout(rawToken, userId) {
  if (rawToken) {
    await pool.query('UPDATE refresh_tokens SET revoked=TRUE WHERE token_hash=$1', [hashToken(rawToken)]);
  }
  await pool.query(`INSERT INTO auth_events (user_id, event_type) VALUES ($1,'LOGOUT')`, [userId]);
}

export async function createUser({ email, password, full_name, role }) {
  const password_hash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1,$2,$3,$4) RETURNING id, email, full_name, role`,
    [email.toLowerCase(), password_hash, full_name, role]
  );
  return rows[0];
}

export async function unlockUser(id) {
  await pool.query('UPDATE users SET failed_attempts=0, locked_until=NULL WHERE id=$1', [id]);
}
