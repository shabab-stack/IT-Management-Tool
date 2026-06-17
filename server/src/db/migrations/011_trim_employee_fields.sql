-- Normalise existing employee text fields: strip leading/trailing whitespace and
-- collapse internal runs of whitespace to a single space, so values that look
-- identical (e.g. "IT Operation Coordinator" vs "IT Operation Coordinator ")
-- stop appearing as separate options in filters. Empty results become NULL.
UPDATE employees SET
  first_name     = NULLIF(regexp_replace(btrim(first_name),     '\s+', ' ', 'g'), ''),
  last_name      = NULLIF(regexp_replace(btrim(last_name),      '\s+', ' ', 'g'), ''),
  full_name      =        regexp_replace(btrim(full_name),      '\s+', ' ', 'g'),
  department     = NULLIF(regexp_replace(btrim(department),     '\s+', ' ', 'g'), ''),
  job_title      = NULLIF(regexp_replace(btrim(job_title),      '\s+', ' ', 'g'), ''),
  macos_username = NULLIF(regexp_replace(btrim(macos_username), '\s+', ' ', 'g'), ''),
  work_location  = NULLIF(regexp_replace(btrim(work_location),  '\s+', ' ', 'g'), '')
WHERE TRUE;
