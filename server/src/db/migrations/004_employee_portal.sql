-- Employee self-service portal: notifications, device sign-off, profile, requests, invites

-- Ticket messages: frozen sender kind + unread tracking
ALTER TABLE ticket_messages ADD COLUMN IF NOT EXISTS author_kind TEXT;     -- 'EMPLOYEE' | 'IT' | 'SYSTEM'
ALTER TABLE ticket_messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;  -- when the reporter has seen it
CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_created ON ticket_messages (ticket_id, created_at);

-- Backfill author_kind for existing rows based on the author's current role
UPDATE ticket_messages m
   SET author_kind = CASE
        WHEN u.role = 'READ_ONLY' THEN 'EMPLOYEE'
        WHEN u.id IS NULL THEN 'SYSTEM'
        ELSE 'IT' END
  FROM users u
 WHERE m.author_id = u.id AND m.author_kind IS NULL;

-- Device acknowledgement (employee accepts responsibility for an assigned asset)
ALTER TABLE asset_assignments ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ;

-- Limited employee-editable profile fields
ALTER TABLE employees ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS preferred_name TEXT;

-- Tickets can reference a specific device (report a problem with a device)
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS asset_id UUID REFERENCES assets(id) ON DELETE SET NULL;

-- Portal account invite / set-password flow (token stored hashed)
ALTER TABLE users ADD COLUMN IF NOT EXISTS setup_token_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS setup_token_expires TIMESTAMPTZ;
