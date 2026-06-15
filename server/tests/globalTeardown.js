// Runs once after the whole test run.
// The disposable Postgres is torn down by the `test:db:down` npm script;
// nothing to clean up in-process here. Kept as an explicit hook for future use.
export default function globalTeardown() {}
