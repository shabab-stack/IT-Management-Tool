-- Employees service (modules/employees/service.js) reads and writes these
-- columns — first/last name, job title, start date — but no earlier migration
-- ever created them on the employees table, so list/create/update all failed
-- with "column e.first_name does not exist". Add them (additive, nullable;
-- existing rows keep their full_name).
ALTER TABLE employees ADD COLUMN IF NOT EXISTS first_name TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS last_name  TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS job_title  TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS start_date DATE;
