ALTER TABLE equipment_requests
  ADD COLUMN IF NOT EXISTS forwarded_to        UUID REFERENCES employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS forwarded_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS manager_status      TEXT CHECK (manager_status IN ('PENDING','APPROVED','REJECTED')),
  ADD COLUMN IF NOT EXISTS manager_note        TEXT,
  ADD COLUMN IF NOT EXISTS manager_decided_at  TIMESTAMPTZ;

GRANT ALL ON TABLE equipment_requests TO murzilli;
