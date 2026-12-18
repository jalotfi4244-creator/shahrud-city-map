PRAGMA foreign_keys = ON;

-- Audit history is append-only. Corrections must be recorded as new events.
CREATE TRIGGER IF NOT EXISTS store_audit_log_no_update
BEFORE UPDATE ON store_audit_log
BEGIN
  SELECT RAISE(ABORT, 'store_audit_log is append-only');
END;

CREATE TRIGGER IF NOT EXISTS store_audit_log_no_delete
BEFORE DELETE ON store_audit_log
BEGIN
  SELECT RAISE(ABORT, 'store_audit_log is append-only');
END;

-- Preserve the identity and creation timestamp of the original administrator.
CREATE TRIGGER IF NOT EXISTS stores_creation_identity_immutable
BEFORE UPDATE OF created_by_admin_id, created_at ON stores
WHEN NEW.created_by_admin_id <> OLD.created_by_admin_id
  OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'store creation identity is immutable');
END;

-- Store removal is represented by status='retired', never a hard delete.
CREATE TRIGGER IF NOT EXISTS stores_no_hard_delete
BEFORE DELETE ON stores
BEGIN
  SELECT RAISE(ABORT, 'stores must be retired, not deleted');
END;
