-- Threaded conversation on an equipment request (employee ↔ IT), like ticket messages.
CREATE TABLE IF NOT EXISTS equipment_request_messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id  UUID NOT NULL REFERENCES equipment_requests(id) ON DELETE CASCADE,
  author_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  author_kind TEXT NOT NULL DEFAULT 'IT' CHECK (author_kind IN ('EMPLOYEE','IT','SYSTEM')),
  body        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_eqreq_messages_request_created
  ON equipment_request_messages (request_id, created_at);

-- Local-dev parity: grant to the app role if it exists (see migration 002).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'murzilli') THEN
    GRANT ALL ON TABLE equipment_request_messages TO murzilli;
  END IF;
END $$;
