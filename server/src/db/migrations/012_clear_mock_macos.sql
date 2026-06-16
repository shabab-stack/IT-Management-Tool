-- The employees.macos_username field was a free-text "Mac model" populated with
-- mock device names that don't correspond to real assets. Devices are now tracked
-- only via the assets register (asset_assignments), so clear the mock values.
-- The column is kept (harmless) to avoid a destructive drop; it's no longer written
-- by the app or shown in the UI.
UPDATE employees SET macos_username = NULL WHERE macos_username IS NOT NULL;
