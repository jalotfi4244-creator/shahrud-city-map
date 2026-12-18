"""Regression tests for the administrator-governed store schema.

These tests use Python's built-in SQLite engine, so CI does not need a D1
database or any paid Cloudflare resource.
"""
from pathlib import Path
import sqlite3
import unittest


ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "database" / "migrations"


class StoreSchemaTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript((MIGRATIONS / "0001_store_admin.sql").read_text())
        self.db.executescript(
            (MIGRATIONS / "0002_store_audit_immutability.sql").read_text()
        )
        self.db.execute(
            "INSERT INTO store_categories(id, slug, name_fa) VALUES (?, ?, ?)",
            ("cat-food", "food", "خوراکی"),
        )

    def tearDown(self):
        self.db.close()

    def create_store(self, store_id="store-1"):
        self.db.execute(
            """
            INSERT INTO stores (
                id, name, category_id, latitude, longitude,
                created_by_admin_id, updated_by_admin_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (store_id, "فروشگاه آزمایشی", "cat-food", 36.42, 54.96, "admin-1", "admin-1"),
        )

    def test_draft_store_is_not_public(self):
        self.create_store()
        rows = self.db.execute(
            "SELECT id FROM public_approved_stores"
        ).fetchall()
        self.assertEqual(rows, [])

    def test_approval_requires_admin_and_timestamp(self):
        self.create_store()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "UPDATE stores SET status = 'approved' WHERE id = 'store-1'"
            )

    def test_only_approved_non_retired_store_is_public(self):
        self.create_store()
        self.db.execute(
            """
            UPDATE stores
            SET status = 'approved', approved_by_admin_id = 'admin-1',
                approved_at = '2026-12-18T00:00:00Z'
            WHERE id = 'store-1'
            """
        )
        self.assertEqual(
            self.db.execute(
                "SELECT id FROM public_approved_stores"
            ).fetchall(),
            [("store-1",)],
        )
        self.db.execute(
            "UPDATE stores SET status = 'suspended' WHERE id = 'store-1'"
        )
        self.assertEqual(
            self.db.execute(
                "SELECT id FROM public_approved_stores"
            ).fetchall(),
            [],
        )

    def test_retired_store_requires_retirement_timestamp(self):
        self.create_store()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "UPDATE stores SET status = 'retired' WHERE id = 'store-1'"
            )

    def test_audit_log_is_append_only(self):
        self.create_store()
        self.db.execute(
            """
            INSERT INTO store_audit_log
                (id, store_id, actor_admin_id, action, after_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            ("audit-1", "store-1", "admin-1", "created", '{"status":"draft"}'),
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "UPDATE store_audit_log SET action = 'updated' WHERE id = 'audit-1'"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "DELETE FROM store_audit_log WHERE id = 'audit-1'"
            )

    def test_store_must_be_retired_not_hard_deleted(self):
        self.create_store()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM stores WHERE id = 'store-1'")

    def test_creator_identity_and_creation_time_are_immutable(self):
        self.create_store()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "UPDATE stores SET created_by_admin_id = 'admin-2' WHERE id = 'store-1'"
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "UPDATE stores SET created_at = '2020-01-01T00:00:00Z' WHERE id = 'store-1'"
            )

    def test_category_cannot_be_deleted_while_referenced(self):
        self.create_store()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM store_categories WHERE id = 'cat-food'")


if __name__ == "__main__":
    unittest.main()
