ALTER TABLE equipment_requests
  ADD COLUMN IF NOT EXISTS forwarded_to        UUID REFERENCES employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS forwarded_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS manager_status      TEXT CHECK (manager_status IN ('PENDING','APPROVED','REJECTED')),
  ADD COLUMN IF NOT EXISTS manager_note        TEXT,
  ADD COLUMN IF NOT EXISTS manager_decided_at  TIMESTAMPTZ;

-- See 002_equipment_requests.sql: guard the legacy grant so it's portable.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'murzilli') THEN
    GRANT ALL ON TABLE equipment_requests TO murzilli;
  END IF;
END $$;
