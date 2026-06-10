-- Seat-based licensing for tools: total seats + plan tier
ALTER TABLE tools ADD COLUMN IF NOT EXISTS seats INT;
ALTER TABLE tools ADD COLUMN IF NOT EXISTS plan TEXT;
