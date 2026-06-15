-- FR-AUDIT-03 / FR-LC-03: audit_logs and lifecycle_events are append-only. The
-- original schema only said so in a comment; enforce it at the DB level so no
-- code path (or operator) can rewrite history. Row-level UPDATE/DELETE raise an
-- error; INSERT is unaffected, and TRUNCATE (which does not fire row triggers)
-- is still available for test resets.
CREATE OR REPLACE FUNCTION prevent_row_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_logs_append_only ON audit_logs;
CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_row_mutation();

DROP TRIGGER IF EXISTS lifecycle_events_append_only ON lifecycle_events;
CREATE TRIGGER lifecycle_events_append_only
  BEFORE UPDATE OR DELETE ON lifecycle_events
  FOR EACH ROW EXECUTE FUNCTION prevent_row_mutation();
