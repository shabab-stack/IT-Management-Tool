-- Extra profile fields for IT-staff users (non-READ_ONLY accounts)
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone        TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS work_location TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title     TEXT;
