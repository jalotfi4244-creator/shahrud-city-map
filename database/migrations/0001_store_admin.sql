PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS store_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_fa TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  category_id TEXT NOT NULL REFERENCES store_categories(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  latitude REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  address_text TEXT,
  phone TEXT,
  website TEXT,
  building_source_type TEXT,
  building_source_id TEXT,
  entrance_source_type TEXT,
  entrance_source_id TEXT,
  floor_label TEXT,
  unit_label TEXT,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'suspended', 'retired')),
  created_by_admin_id TEXT NOT NULL,
  updated_by_admin_id TEXT NOT NULL,
  approved_by_admin_id TEXT,
  approved_at TEXT,
  retired_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (
    (status = 'approved' AND approved_by_admin_id IS NOT NULL AND approved_at IS NOT NULL)
    OR status <> 'approved'
  ),
  CHECK (
    (status = 'retired' AND retired_at IS NOT NULL)
    OR status <> 'retired'
  )
);

CREATE INDEX IF NOT EXISTS idx_stores_public_extent
  ON stores(status, latitude, longitude);

CREATE INDEX IF NOT EXISTS idx_stores_category_status
  ON stores(category_id, status);

CREATE TABLE IF NOT EXISTS store_audit_log (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  actor_admin_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (
    action IN ('created', 'updated', 'location_changed', 'approved', 'suspended', 'reinstated', 'retired')
  ),
  before_json TEXT CHECK (before_json IS NULL OR json_valid(before_json)),
  after_json TEXT CHECK (after_json IS NULL OR json_valid(after_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_store_audit_store_created
  ON store_audit_log(store_id, created_at);

-- Public map reads must use this view, never the base stores table.
CREATE VIEW IF NOT EXISTS public_approved_stores AS
SELECT
  id,
  name,
  category_id,
  latitude,
  longitude,
  address_text,
  phone,
  website,
  building_source_type,
  building_source_id,
  entrance_source_type,
  entrance_source_id,
  floor_label,
  unit_label,
  approved_at,
  updated_at
FROM stores
WHERE status = 'approved'
  AND retired_at IS NULL;
