-- Dashboard tables. users.id is the Better Auth user ID. Corsair's own five tables live in corsair.sql.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per owner + verified Google subject. tenant_id is the active Corsair tenant.
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  google_sub TEXT NOT NULL,
  email TEXT NOT NULL,
  label TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- active | needs_reconnect
  tenant_id TEXT NOT NULL,
  last_discovery_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, google_sub)
);

-- One-time OAuth attempts. A fresh tenant per attempt keeps a wrong-account reconnect from replacing a good grant.
CREATE TABLE IF NOT EXISTS connection_attempts (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  connection_id TEXT REFERENCES connections(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL,
  state_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_access (
  connection_id TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
  project_number TEXT NOT NULL,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  state TEXT NOT NULL,
  parent TEXT,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (connection_id, project_number)
);
CREATE INDEX IF NOT EXISTS project_access_number_idx ON project_access (project_number);

CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_number TEXT NOT NULL,
  project_id TEXT NOT NULL,
  kind TEXT NOT NULL, -- api_key | oauth_client
  label TEXT NOT NULL,
  provider_ref TEXT, -- e.g. projects/123/locations/global/keys/abc
  metadata JSONB NOT NULL DEFAULT '{}',
  ciphertext TEXT, -- null while a Google key exists but its local save is pending
  status TEXT NOT NULL DEFAULT 'active', -- active | save_pending | revoked
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS credentials_project_idx ON credentials (owner_id, project_number);

CREATE TABLE IF NOT EXISTS operations (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  connection_id TEXT REFERENCES connections(id) ON DELETE SET NULL,
  project_number TEXT,
  kind TEXT NOT NULL,
  summary TEXT NOT NULL,
  request_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued', -- queued | running | succeeded | failed | needs_attention
  google_operation TEXT,
  input JSONB NOT NULL DEFAULT '{}',
  result JSONB,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, request_id)
);
CREATE INDEX IF NOT EXISTS operations_owner_idx ON operations (owner_id, created_at DESC);

-- Auth moved to Better Auth (its own tables); users keeps only the role mapping.
DROP TABLE IF EXISTS sessions;
ALTER TABLE users DROP COLUMN IF EXISTS password_hash;

-- v2: workspace, lifecycle, alerts, automation ----------------------------------------------------------------
-- One workspace per install. Every member works on the same accounts and projects; roles gate what they can do.
-- owner_id columns hold the workspace owner (the first administrator). actor_id records who did it.
ALTER TABLE operations ADD COLUMN IF NOT EXISTS actor_id TEXT;
UPDATE users SET role = 'developer' WHERE role = 'member';

ALTER TABLE credentials ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS rotated_from TEXT;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS last_tested_at TIMESTAMPTZ;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS last_test_ok BOOLEAN;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'dashboard'; -- dashboard | api | mcp

CREATE TABLE IF NOT EXISTS invites (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'developer', -- admin | developer | viewer
  invited_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ
);

-- Personal access tokens for the REST API, CLI and MCP server. Only a SHA-256 of the token is stored.
CREATE TABLE IF NOT EXISTS api_tokens (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT '{read}', -- read | write | reveal
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info', -- info | warning | critical
  title TEXT NOT NULL,
  body TEXT,
  href TEXT,
  dedupe_key TEXT NOT NULL,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS notifications_owner_idx ON notifications (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  secret_ciphertext TEXT NOT NULL,
  events TEXT[] NOT NULL DEFAULT '{*}',
  last_status INT,
  last_delivery_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Workspace settings (Slack webhook, Vercel token, ...). Secret values are sealed with the vault.
CREATE TABLE IF NOT EXISTS settings (
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  secret BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, key)
);

-- Where a key is pushed (Vercel env var today). One row per credential + target.
CREATE TABLE IF NOT EXISTS key_syncs (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL REFERENCES credentials(id) ON DELETE CASCADE,
  target TEXT NOT NULL, -- vercel
  config JSONB NOT NULL, -- { projectId, envName, environments[] }
  last_synced_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
