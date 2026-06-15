// Jest config for the server test suite.
// The project is native ESM ("type": "module"), so tests run under
// `node --experimental-vm-modules` (see the "test" script) with no Babel transform.
export default {
  testEnvironment: 'node',

  // Load .env.test BEFORE any module (incl. the pg pool in config/db.js) is imported.
  setupFiles: ['<rootDir>/tests/loadEnv.js'],

  // Spin migrations up once, tear the pool down once, around the whole run.
  globalSetup: '<rootDir>/tests/globalSetup.js',
  globalTeardown: '<rootDir>/tests/globalTeardown.js',

  testMatch: ['**/__tests__/**/*.test.js'],

  // No transform — Node runs the ESM directly.
  transform: {},

  // DB-backed tests are a touch slower than the 5s default.
  testTimeout: 15000,

  // Run test files serially: they share one Postgres and truncate between tests.
  maxWorkers: 1,

  clearMocks: true,
};
