-- Tools service (modules/tools/service.js) create/update write admin_email and
-- billing_cycle, but no earlier migration created them — so creating or updating
-- a tool failed with "column admin_email does not exist". Add them (additive).
ALTER TABLE tools ADD COLUMN IF NOT EXISTS admin_email   TEXT;
ALTER TABLE tools ADD COLUMN IF NOT EXISTS billing_cycle TEXT DEFAULT 'MONTHLY';
