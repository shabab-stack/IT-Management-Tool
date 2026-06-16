-- The ticket SLA (deadline + breach) feature was removed. Drop the now-unused
-- column. (No data of value — it only held a derived deadline timestamp.)
ALTER TABLE tickets DROP COLUMN IF EXISTS sla_deadline;
