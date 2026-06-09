-- Track who purchased / procured each asset (person, department, or contact)
ALTER TABLE assets ADD COLUMN IF NOT EXISTS purchased_by TEXT;
