CREATE TABLE IF NOT EXISTS equipment_requests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  item_type   TEXT NOT NULL,
  quantity    INT  NOT NULL DEFAULT 1,
  details     TEXT,
  urgency     TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (urgency IN ('LOW','MEDIUM','HIGH')),
  status      TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  review_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Grant to the legacy "murzilli" role only if it exists. The migrating user
-- already owns the table; this guard keeps the migration portable across
-- environments (test DB, production itadmin, fresh dev DBs) that don't have it.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'murzilli') THEN
    GRANT ALL ON TABLE equipment_requests TO murzilli;
  END IF;
END $$;
