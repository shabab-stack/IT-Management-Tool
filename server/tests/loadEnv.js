// Runs before any test module is imported (jest "setupFiles").
// Loads .env.test so the pg pool in src/config/db.js connects to the test database.
import { config } from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(__dirname, '..', '.env.test') });
