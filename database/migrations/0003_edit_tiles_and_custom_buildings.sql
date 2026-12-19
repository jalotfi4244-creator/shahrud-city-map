PRAGMA foreign_keys = ON;

-- Persistent 20 m editing cells. Cells are created on demand, not pre-seeded
-- across the whole city. Their identity is the integer grid coordinate pair.
CREATE TABLE IF NOT EXISTS edit_tiles (
  tile_id TEXT PRIMARY KEY,
  east_index INTEGER NOT NULL,
  north_index INTEGER NOT NULL,
  tile_size_m INTEGER NOT NULL DEFAULT 20 CHECK (tile_size_m = 20),
  grid_version INTEGER NOT NULL DEFAULT 1 CHECK (grid_version > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (grid_version, east_index, north_index),
  CHECK (tile_id = 'T20-E' || east_index || '-N' || north_index)
);

CREATE INDEX IF NOT EXISTS idx_edit_tiles_grid
  ON edit_tiles(grid_version, east_index, north_index);

-- One row per real/logical building, regardless of how many edit tiles it
-- intersects. geometry_json is the complete GeoJSON Polygon/MultiPolygon.
CREATE TABLE IF NOT EXISTS custom_buildings (
  id TEXT PRIMARY KEY CHECK (id GLOB 'BLD-*'),
  geometry_json TEXT NOT NULL CHECK (json_valid(geometry_json)),
  anchor_longitude REAL NOT NULL CHECK (anchor_longitude BETWEEN 54.8 AND 55.2),
  anchor_latitude REAL NOT NULL CHECK (anchor_latitude BETWEEN 36.2 AND 36.6),
  asset_path TEXT NOT NULL CHECK (
    asset_path GLOB '/assets/buildings/*.png'
    AND instr(asset_path, '..') = 0
    AND instr(asset_path, '?') = 0
    AND instr(asset_path, '#') = 0
  ),
  scale REAL NOT NULL DEFAULT 1 CHECK (scale > 0 AND scale <= 20),
  rotation REAL NOT NULL DEFAULT 0 CHECK (rotation BETWEEN -360 AND 360),
  sprite_anchor TEXT NOT NULL DEFAULT 'bottom' CHECK (sprite_anchor IN ('bottom', 'center')),
  height_m REAL CHECK (height_m IS NULL OR height_m BETWEEN 0 AND 150),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'retired')),
  created_by_admin_id TEXT NOT NULL,
  updated_by_admin_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_custom_buildings_status
  ON custom_buildings(status, updated_at);

-- Derived spatial membership. Never duplicate a building row or PNG per tile.
CREATE TABLE IF NOT EXISTS edit_tile_buildings (
  tile_id TEXT NOT NULL REFERENCES edit_tiles(tile_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  building_id TEXT NOT NULL REFERENCES custom_buildings(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  intersection_area_m2 REAL NOT NULL CHECK (intersection_area_m2 > 0),
  PRIMARY KEY (tile_id, building_id)
);

CREATE INDEX IF NOT EXISTS idx_edit_tile_buildings_building
  ON edit_tile_buildings(building_id, tile_id);

CREATE TABLE IF NOT EXISTS custom_building_audit (
  id TEXT PRIMARY KEY,
  building_id TEXT NOT NULL REFERENCES custom_buildings(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  actor_admin_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN (
    'created', 'updated', 'geometry_changed', 'asset_changed',
    'approved', 'retired', 'restored'
  )),
  before_json TEXT CHECK (before_json IS NULL OR json_valid(before_json)),
  after_json TEXT CHECK (after_json IS NULL OR json_valid(after_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_custom_building_audit_history
  ON custom_building_audit(building_id, created_at);

-- A retired building remains in history and is never hard-deleted.
CREATE TRIGGER IF NOT EXISTS custom_buildings_no_hard_delete
BEFORE DELETE ON custom_buildings
BEGIN
  SELECT RAISE(ABORT, 'custom buildings must be retired, not deleted');
END;

CREATE TRIGGER IF NOT EXISTS custom_building_audit_no_update
BEFORE UPDATE ON custom_building_audit
BEGIN
  SELECT RAISE(ABORT, 'custom building audit is append-only');
END;

CREATE TRIGGER IF NOT EXISTS custom_building_audit_no_delete
BEFORE DELETE ON custom_building_audit
BEGIN
  SELECT RAISE(ABORT, 'custom building audit is append-only');
END;

CREATE VIEW IF NOT EXISTS public_approved_custom_buildings AS
SELECT
  id, geometry_json, anchor_longitude, anchor_latitude,
  asset_path, scale, rotation, sprite_anchor, height_m, updated_at
FROM custom_buildings
WHERE status = 'approved';
