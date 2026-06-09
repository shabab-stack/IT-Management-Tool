-- Sub-category for assets (esp. Accessory: headphones, mouse, charger, hub, etc.)
ALTER TABLE assets ADD COLUMN IF NOT EXISTS subcategory TEXT;
