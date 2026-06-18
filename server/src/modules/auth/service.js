import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { pool } from '../../config/db.js';
import { logAudit } from '../../middleware/auditLog.js';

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
      await logAudit({ userId: user.id, action: attempts >= MAX_FAILED ? 'LOCKED' : 'FAILED_LOGIN', entity: 'auth', entityId: user.id, ip }).catch(() => {});
    } else {
      await pool.query(`INSERT INTO auth_events (event_type, ip_address, user_agent) VALUES ($1,$2,$3)`, ['FAILED_LOGIN', ip, userAgent]);
      await logAudit({ userId: null, action: 'FAILED_LOGIN', entity: 'auth', entityId: email?.toLowerCase() ?? null, ip }).catch(() => {});
    }
    const err = new Error('Invalid credentials'); err.status = 401; throw err;
  }

  if (user.locked_until && user.locked_until > new Date()) {
    const err = new Error('Account locked'); err.status = 403; throw err;
  }

  await pool.query('UPDATE users SET failed_attempts=0, locked_until=NULL WHERE id=$1', [user.id]);
  await pool.query(`INSERT INTO auth_events (user_id, event_type, ip_address, user_agent) VALUES ($1,'LOGIN',$2,$3)`, [user.id, ip, userAgent]);
  await logAudit({ userId: user.id, action: 'LOGIN', entity: 'auth', entityId: user.id, ip }).catch(() => {});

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
  await logAudit({ userId, action: 'LOGOUT', entity: 'auth', entityId: userId }).catch(() => {});
}

export async function listUsers() {
  const { rows } = await pool.query(
    `SELECT id, email, full_name, role, is_active, failed_attempts, locked_until, created_at,
            (setup_token_hash IS NOT NULL AND is_active = FALSE) AS pending_setup
     FROM users ORDER BY created_at DESC`
  );
  return rows;
}

export async function listITStaff() {
  const { rows } = await pool.query(
    `SELECT id, full_name, email, role FROM users WHERE role != 'READ_ONLY' AND is_active = TRUE ORDER BY full_name`
  );
  return rows;
}

/**
 * Public self-signup: create an active READ_ONLY login (+ an employee record so the
 * self-service portal resolves their data), email a welcome note, and log them in.
 */
export async function register({ full_name, email, password }, ip, userAgent) {
  const name = (full_name ?? '').trim();
  const cleanEmail = (email ?? '').trim().toLowerCase();
  if (!name || !cleanEmail || !password) {
    const e = new Error('Full name, email and password are required.'); e.status = 400; throw e;
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
    const e = new Error('Please enter a valid email address.'); e.status = 400; throw e;
  }
  if (password.length < 8) {
    const e = new Error('Password must be at least 8 characters.'); e.status = 400; throw e;
  }

  const { rows: [existing] } = await pool.query('SELECT id FROM users WHERE email=$1', [cleanEmail]);
  if (existing) {
    const e = new Error('An account with this email already exists. Try signing in instead.'); e.status = 409; throw e;
  }

  const password_hash = await bcrypt.hash(password, 12);
  const { rows: [user] } = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role, is_active)
     VALUES ($1,$2,$3,'READ_ONLY',TRUE)
     RETURNING id, email, full_name, role`,
    [cleanEmail, password_hash, name]
  );

  // Link to an employee record (create one if this email isn't an employee yet) so /my works.
  const { rows: [emp] } = await pool.query(
    `SELECT id FROM employees WHERE lower(email)=lower($1) AND deleted_at IS NULL`, [cleanEmail]
  );
  if (!emp) {
    // New self-signups start INACTIVE — they're activated by onboarding via Lifecycle.
    await pool.query(`INSERT INTO employees (full_name, email, status) VALUES ($1,$2,'INACTIVE')`, [name, cleanEmail]);
  }

  const { sendMail, welcomeEmail } = await import('../../services/email.js');
  const portalUrl = process.env.CLIENT_URL ?? 'http://localhost:5173';
  await sendMail({
    to: cleanEmail,
    subject: 'Welcome to the Murzilli IT portal',
    html: welcomeEmail({ user, portalUrl }),
  }).catch(err => console.error('Welcome email failed:', err.message));

  // Log them straight in.
  await pool.query(`INSERT INTO auth_events (user_id, event_type, ip_address, user_agent) VALUES ($1,'LOGIN',$2,$3)`, [user.id, ip, userAgent]);
  await logAudit({ userId: user.id, action: 'REGISTER', entity: 'auth', entityId: user.id, ip }).catch(() => {});
  const family = crypto.randomUUID();
  const accessToken = issueAccess(user);
  const refreshToken = await issueRefresh(user.id, family);
  return { accessToken, refreshToken };
}

export async function createUser({ email, password, full_name, role }) {
  if (!email || !password || !full_name || !role) {
    const e = new Error('email, password, full_name and role are required'); e.status = 400; throw e;
  }
  const password_hash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ($1,$2,$3,$4)
     RETURNING id, email, full_name, role, is_active, created_at`,
    [email.toLowerCase(), password_hash, full_name, role]
  );
  return rows[0];
}

/**
 * Invite an employee to the portal: ensure a READ_ONLY login exists for their email,
 * generate a one-time setup token (7-day expiry), and email them a set-password link.
 */
export async function inviteEmployee(employeeId) {
  const { rows: [emp] } = await pool.query(
    `SELECT id, full_name, email FROM employees WHERE id=$1 AND deleted_at IS NULL`,
    [employeeId]
  );
  if (!emp) { const e = new Error('Employee not found'); e.status = 404; throw e; }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  // Create the login if absent (inactive until they set a password), else just attach a fresh token.
  const placeholder = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 12);
  await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role, is_active, setup_token_hash, setup_token_expires)
     VALUES ($1,$2,$3,'READ_ONLY',FALSE,$4,$5)
     ON CONFLICT (email) DO UPDATE
       SET setup_token_hash = EXCLUDED.setup_token_hash,
           setup_token_expires = EXCLUDED.setup_token_expires`,
    [emp.email.toLowerCase(), placeholder, emp.full_name, tokenHash, expires]
  );

  const { sendMail, inviteEmail } = await import('../../services/email.js');
  const setupUrl = `${process.env.CLIENT_URL ?? 'http://localhost:5173'}/set-password?token=${rawToken}`;
  await sendMail({
    to: emp.email,
    subject: 'Set up your IT portal account',
    html: inviteEmail({ employee: emp, setupUrl }),
  }).catch(err => console.error('Invite email failed:', err.message));

  return { ok: true, email: emp.email };
}

const STAFF_ROLES = ['IT_ADMIN', 'IT_MANAGER'];

/**
 * Promote an existing employee to an IT staff login (IT_ADMIN / IT_MANAGER).
 * IT staff are employees at baseline, so we derive the login from the employee
 * record rather than re-typing name/email/password.
 *   - No login yet (or an inactive, never-set-up one) → create/refresh it with the
 *     chosen role, inactive, and email a one-time set-password link (invited:true).
 *   - An active login already exists → just set the role in place (invited:false),
 *     so we never lock out someone who already has a working account.
 */
export async function promoteToStaff({ employee_id, role }) {
  if (!STAFF_ROLES.includes(role)) {
    const e = new Error('role must be IT_ADMIN or IT_MANAGER'); e.status = 400; throw e;
  }
  const { rows: [emp] } = await pool.query(
    `SELECT id, full_name, email FROM employees WHERE id=$1 AND deleted_at IS NULL`,
    [employee_id]
  );
  if (!emp) { const e = new Error('Employee not found'); e.status = 404; throw e; }

  const { rows: [existing] } = await pool.query(
    `SELECT id, is_active, role FROM users WHERE email=$1`, [emp.email.toLowerCase()]
  );

  if (existing && existing.is_active) {
    const roleChanged = existing.role !== role;
    await pool.query(`UPDATE users SET role=$1, updated_at=NOW() WHERE id=$2`, [role, existing.id]);

    // They already have a working login, so there's no password to set — just let
    // them know their access level changed. Only email when the role actually moved.
    if (roleChanged) {
      const { sendMail, staffRoleEmail } = await import('../../services/email.js');
      const portalUrl = process.env.CLIENT_URL ?? 'http://localhost:5173';
      await sendMail({
        to: emp.email,
        subject: `You're now an ${role.replace(/_/g, ' ')} on the IT platform`,
        html: staffRoleEmail({ user: { full_name: emp.full_name, email: emp.email }, role, portalUrl }),
      }).catch(err => console.error('Staff role-change email failed:', err.message));
    }

    return { ok: true, email: emp.email, full_name: emp.full_name, role, invited: false, notified: roleChanged };
  }

  // No active login → (re)issue a setup invite carrying the chosen staff role.
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const placeholder = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 12);
  await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role, is_active, setup_token_hash, setup_token_expires)
     VALUES ($1,$2,$3,$4,FALSE,$5,$6)
     ON CONFLICT (email) DO UPDATE
       SET role = EXCLUDED.role,
           full_name = EXCLUDED.full_name,
           setup_token_hash = EXCLUDED.setup_token_hash,
           setup_token_expires = EXCLUDED.setup_token_expires`,
    [emp.email.toLowerCase(), placeholder, emp.full_name, role, tokenHash, expires]
  );

  const { sendMail, inviteEmail } = await import('../../services/email.js');
  const setupUrl = `${process.env.CLIENT_URL ?? 'http://localhost:5173'}/set-password?token=${rawToken}`;
  await sendMail({
    to: emp.email,
    subject: 'Set up your IT staff account',
    html: inviteEmail({ employee: emp, setupUrl }),
  }).catch(err => console.error('Staff invite email failed:', err.message));

  return { ok: true, email: emp.email, full_name: emp.full_name, role, invited: true };
}

/** Public: complete account setup by setting a password from a valid token. */
export async function setPassword(rawToken, password) {
  if (!rawToken || !password || password.length < 8) {
    const e = new Error('A valid token and a password of at least 8 characters are required.'); e.status = 400; throw e;
  }
  const tokenHash = hashToken(rawToken);
  const { rows: [user] } = await pool.query(
    `SELECT id FROM users WHERE setup_token_hash=$1 AND setup_token_expires > NOW()`,
    [tokenHash]
  );
  if (!user) { const e = new Error('This setup link is invalid or has expired.'); e.status = 400; throw e; }

  const password_hash = await bcrypt.hash(password, 12);
  await pool.query(
    `UPDATE users SET password_hash=$1, is_active=TRUE, failed_attempts=0, locked_until=NULL,
            setup_token_hash=NULL, setup_token_expires=NULL, updated_at=NOW()
      WHERE id=$2`,
    [password_hash, user.id]
  );
  return { ok: true };
}

export async function updateUser(id, { full_name, role, is_active }) {
  const { rows } = await pool.query(
    `UPDATE users
     SET full_name = COALESCE($1, full_name),
         role      = COALESCE($2, role),
         is_active = COALESCE($3, is_active)
     WHERE id = $4
     RETURNING id, email, full_name, role, is_active, created_at`,
    [full_name ?? null, role ?? null, is_active ?? null, id]
  );
  if (!rows[0]) { const e = new Error('User not found'); e.status = 404; throw e; }
  return rows[0];
}

export async function unlockUser(id) {
  await pool.query('UPDATE users SET failed_attempts=0, locked_until=NULL WHERE id=$1', [id]);
}

export async function forgotPassword(email) {
  const { rows: [user] } = await pool.query(
    `SELECT id, full_name, email FROM users WHERE email=$1 AND is_active=TRUE`,
    [email.toLowerCase()]
  );
  // Always return ok — never reveal whether an email exists
  if (!user) return { ok: true };

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await pool.query(
    `UPDATE users SET setup_token_hash=$1, setup_token_expires=$2 WHERE id=$3`,
    [tokenHash, expires, user.id]
  );

  const { sendMail, resetPasswordEmail } = await import('../../services/email.js');
  const resetUrl = `${process.env.CLIENT_URL ?? 'http://localhost:5173'}/reset-password?token=${rawToken}`;
  await sendMail({
    to: user.email,
    subject: 'Reset your IT Manager password',
    html: resetPasswordEmail({ user, resetUrl }),
  }).catch(err => console.error('Reset email failed:', err.message));

  return { ok: true };
}

export async function deactivateUser(targetId, callerId) {
  if (targetId === callerId) {
    const e = new Error('You cannot deactivate your own account'); e.status = 400; throw e;
  }
  await pool.query(
    `UPDATE users SET is_active=FALSE WHERE id=$1`,
    [targetId]
  );
  // Revoke all refresh tokens so active sessions end immediately
  await pool.query(`UPDATE refresh_tokens SET revoked=TRUE WHERE user_id=$1`, [targetId]);
}
