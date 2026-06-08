import 'dotenv/config';
import bcrypt from 'bcrypt';
import { pool } from '../config/db.js';

const ADMIN_EMAIL    = process.env.SEED_EMAIL    ?? 'admin@it.local';
const ADMIN_PASSWORD = process.env.SEED_PASSWORD ?? 'Admin1234!';
const ADMIN_NAME     = process.env.SEED_NAME     ?? 'IT Admin';

const hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
const { rows } = await pool.query(
  `INSERT INTO users (email, password_hash, full_name, role)
   VALUES ($1, $2, $3, 'IT_ADMIN')
   ON CONFLICT (email) DO NOTHING
   RETURNING id, email, role`,
  [ADMIN_EMAIL, hash, ADMIN_NAME]
);

if (rows[0]) console.log('Seeded admin user:', rows[0]);
else         console.log('Admin user already exists, skipped.');

await pool.end();
