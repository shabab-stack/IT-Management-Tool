// Runs once before the whole test run.
// Applies all migrations to the (already-running) disposable test database by
// invoking the real migrate.js — so tests exercise the same schema as production.
import { config } from 'dotenv';
import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.join(__dirname, '..');

export default function globalSetup() {
  // globalSetup runs in its own process, so load the test env here too.
  config({ path: path.join(serverRoot, '.env.test') });

  execFileSync('node', ['src/db/migrate.js'], {
    cwd: serverRoot,
    stdio: 'inherit',
    env: process.env,
  });
}
