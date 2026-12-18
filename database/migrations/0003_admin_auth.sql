PRAGMA foreign_keys = ON;

-- No default administrator is seeded. The first super-admin must be provisioned
-- through a one-time operator-controlled process after D1 is configured.
CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE
    CHECK (length(username) BETWEEN 3 AND 64 AND username = lower(trim(username))),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 100),
  password_hash TEXT NOT NULL
    CHECK (length(password_hash) BETWEEN 40 AND 512),
  role TEXT NOT NULL DEFAULT 'admin'
    CHECK (role IN ('admin', 'super_admin')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'disabled')),
  created_by_admin_id TEXT REFERENCES admin_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_users_status
  ON admin_users(status, role);

-- Store only SHA-256 digests of opaque random session and CSRF tokens.
-- Raw tokens are returned once to the browser and never persisted.
CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES admin_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  token_hash TEXT NOT NULL UNIQUE
    CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  csrf_hash TEXT NOT NULL
    CHECK (length(csrf_hash) = 64 AND csrf_hash NOT GLOB '*[^0-9a-f]*'),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin_expiry
  ON admin_sessions(admin_id, expires_at, revoked_at);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expiry
  ON admin_sessions(expires_at);

-- Rate-limit key is a keyed digest of normalized username and client network
-- identity; raw IP addresses and attempted passwords are never stored here.
CREATE TABLE IF NOT EXISTS admin_login_limits (
  limit_key_hash TEXT PRIMARY KEY
    CHECK (length(limit_key_hash) = 64 AND limit_key_hash NOT GLOB '*[^0-9a-f]*'),
  window_started_at TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  locked_until TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Append-only security events: login success/failure, logout, session revocation,
-- admin creation/disablement, and privilege changes.
CREATE TABLE IF NOT EXISTS admin_security_events (
  id TEXT PRIMARY KEY,
  actor_admin_id TEXT REFERENCES admin_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  target_admin_id TEXT REFERENCES admin_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'login_succeeded',
    'login_failed',
    'logout',
    'session_revoked',
    'admin_created',
    'admin_disabled',
    'admin_enabled',
    'role_changed',
    'password_changed'
  )),
  details_json TEXT CHECK (details_json IS NULL OR json_valid(details_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_security_events_created
  ON admin_security_events(created_at);
CREATE INDEX IF NOT EXISTS idx_admin_security_events_actor
  ON admin_security_events(actor_admin_id, created_at);

CREATE TRIGGER IF NOT EXISTS admin_security_events_no_update
BEFORE UPDATE ON admin_security_events
BEGIN
  SELECT RAISE(ABORT, 'admin_security_events is append-only');
END;

CREATE TRIGGER IF NOT EXISTS admin_security_events_no_delete
BEFORE DELETE ON admin_security_events
BEGIN
  SELECT RAISE(ABORT, 'admin_security_events is append-only');
END;

CREATE TRIGGER IF NOT EXISTS admin_users_creation_identity_immutable
BEFORE UPDATE OF created_by_admin_id, created_at ON admin_users
WHEN NEW.created_by_admin_id IS NOT OLD.created_by_admin_id
  OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'admin creation identity is immutable');
END;

CREATE TRIGGER IF NOT EXISTS admin_users_no_hard_delete
BEFORE DELETE ON admin_users
BEGIN
  SELECT RAISE(ABORT, 'admin accounts must be disabled, not deleted');
END;

CREATE TRIGGER IF NOT EXISTS admin_sessions_identity_immutable
BEFORE UPDATE OF admin_id, token_hash, csrf_hash, created_at, expires_at ON admin_sessions
WHEN NEW.admin_id <> OLD.admin_id
  OR NEW.token_hash <> OLD.token_hash
  OR NEW.csrf_hash <> OLD.csrf_hash
  OR NEW.created_at <> OLD.created_at
  OR NEW.expires_at <> OLD.expires_at
BEGIN
  SELECT RAISE(ABORT, 'admin session identity is immutable');
END;

CREATE TRIGGER IF NOT EXISTS admin_sessions_no_hard_delete
BEFORE DELETE ON admin_sessions
BEGIN
  SELECT RAISE(ABORT, 'admin sessions must be revoked, not deleted');
END;
