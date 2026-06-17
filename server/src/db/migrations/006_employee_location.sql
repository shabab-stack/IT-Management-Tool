-- Employee work location: which office or remote they are currently working from.
-- Employees set this themselves from the portal; IT can also update it.
ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS work_location TEXT
  CHECK (work_location IN ('London','Dubai','Budapest','Lahore','Remote') OR work_location IS NULL);
