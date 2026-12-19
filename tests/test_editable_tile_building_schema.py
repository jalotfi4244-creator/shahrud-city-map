"""Regression tests for the 20 m tile and unified cross-tile building schema."""
from pathlib import Path
import json
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "database" / "migrations"


class EditableTileBuildingSchemaTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript((MIGRATIONS / "0001_store_admin.sql").read_text())
        self.db.executescript((MIGRATIONS / "0002_store_audit_immutability.sql").read_text())
        self.db.executescript((MIGRATIONS / "0003_edit_tiles_and_custom_buildings.sql").read_text())

    def tearDown(self):
        self.db.close()

    def add_tile(self, tile_id, east, north):
        self.db.execute(
            "INSERT INTO edit_tiles(tile_id, east_index, north_index) VALUES (?, ?, ?)",
            (tile_id, east, north),
        )

    def add_building(self, building_id="BLD-000125"):
        geometry = {
            "type": "Polygon",
            "coordinates": [[[55.0031, 36.4331], [55.00345, 36.4331],
                             [55.00345, 36.43322], [55.0031, 36.43322],
                             [55.0031, 36.4331]]],
        }
        self.db.execute(
            """INSERT INTO custom_buildings
               (id, geometry_json, anchor_longitude, anchor_latitude, asset_path,
                created_by_admin_id, updated_by_admin_id)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (building_id, json.dumps(geometry), 55.0031, 36.4331,
             "/assets/buildings/building-000125.png", "admin-1", "admin-1"),
        )

    def test_one_building_can_intersect_multiple_tiles_without_duplication(self):
        self.add_tile("T20-E123-N456", 123, 456)
        self.add_tile("T20-E124-N456", 124, 456)
        self.add_building()
        self.db.executemany(
            """INSERT INTO edit_tile_buildings(tile_id, building_id, intersection_area_m2)
               VALUES (?, ?, ?)""",
            [("T20-E123-N456", "BLD-000125", 120.0),
             ("T20-E124-N456", "BLD-000125", 64.0)],
        )
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM custom_buildings").fetchone()[0], 1
        )
        self.assertEqual(
            self.db.execute(
                "SELECT COUNT(*) FROM edit_tile_buildings WHERE building_id = ?",
                ("BLD-000125",),
            ).fetchone()[0], 2
        )

    def test_tile_ids_must_match_grid_indices_and_size_is_fixed(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.add_tile("T20-E123-N456", 124, 456)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO edit_tiles(tile_id, east_index, north_index, tile_size_m) VALUES (?, ?, ?, ?)",
                ("T20-E123-N456", 123, 456, 50),
            )

    def test_asset_path_rejects_traversal_and_non_png(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                """INSERT INTO custom_buildings
                   (id, geometry_json, anchor_longitude, anchor_latitude, asset_path,
                    created_by_admin_id, updated_by_admin_id)
                   VALUES ('BLD-BAD', '{}', 55, 36.4, '/assets/buildings/../secret.png', 'a', 'a')"""
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                """INSERT INTO custom_buildings
                   (id, geometry_json, anchor_longitude, anchor_latitude, asset_path,
                    created_by_admin_id, updated_by_admin_id)
                   VALUES ('BLD-BAD2', '{}', 55, 36.4, '/assets/buildings/file.jpg', 'a', 'a')"""
            )

    def test_only_approved_buildings_are_public(self):
        self.add_building()
        self.assertEqual(self.db.execute(
            "SELECT id FROM public_approved_custom_buildings"
        ).fetchall(), [])
        self.db.execute(
            "UPDATE custom_buildings SET status = 'approved' WHERE id = 'BLD-000125'"
        )
        self.assertEqual(self.db.execute(
            "SELECT id FROM public_approved_custom_buildings"
        ).fetchall(), [("BLD-000125",)])

    def test_building_audit_is_append_only_and_buildings_are_retired(self):
        self.add_building()
        self.db.execute(
            """INSERT INTO custom_building_audit
               (id, building_id, actor_admin_id, action, after_json)
               VALUES ('audit-1', 'BLD-000125', 'admin-1', 'created', '{"status":"draft"}')"""
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "UPDATE custom_building_audit SET action = 'updated' WHERE id = 'audit-1'"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM custom_buildings WHERE id = 'BLD-000125'")

    def test_tile_building_membership_has_foreign_keys(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                """INSERT INTO edit_tile_buildings(tile_id, building_id, intersection_area_m2)
                   VALUES ('T20-E1-N1', 'BLD-MISSING', 1)"""
            )


if __name__ == "__main__":
    unittest.main()
