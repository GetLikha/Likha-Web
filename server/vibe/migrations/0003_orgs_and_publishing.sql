PRAGMA foreign_keys = ON;

CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE organization_members (
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('owner','admin','editor','viewer')),
  can_publish INTEGER NOT NULL DEFAULT 0 CHECK(can_publish IN (0,1)),
  can_invite INTEGER NOT NULL DEFAULT 0 CHECK(can_invite IN (0,1)),
  can_delete_sites INTEGER NOT NULL DEFAULT 0 CHECK(can_delete_sites IN (0,1)),
  added_at INTEGER NOT NULL,
  added_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY(org_id, user_id)
);
CREATE INDEX organization_members_user ON organization_members(user_id);

CREATE TABLE organization_invites (
  token_hash TEXT PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT COLLATE NOCASE,
  role TEXT NOT NULL CHECK(role IN ('admin','editor','viewer')),
  can_publish INTEGER NOT NULL DEFAULT 0 CHECK(can_publish IN (0,1)),
  can_invite INTEGER NOT NULL DEFAULT 0 CHECK(can_invite IN (0,1)),
  can_delete_sites INTEGER NOT NULL DEFAULT 0 CHECK(can_delete_sites IN (0,1)),
  expires_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  accepted_at INTEGER,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX organization_invites_org ON organization_invites(org_id, expires_at);

ALTER TABLE projects ADD COLUMN org_id TEXT REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX projects_org ON projects(org_id, updated_at);

CREATE TABLE provider_connections (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('github','cloudflare')),
  account_label TEXT NOT NULL,
  account_id TEXT NOT NULL DEFAULT '',
  sealed_token TEXT NOT NULL,
  scopes TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, provider)
);

CREATE TABLE project_publish_targets (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('github','cloudflare')),
  target_owner TEXT NOT NULL DEFAULT '',
  target_repo TEXT NOT NULL DEFAULT '',
  target_branch TEXT NOT NULL DEFAULT 'main',
  target_project TEXT NOT NULL DEFAULT '',
  custom_domain TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE TABLE project_deployments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('github','cloudflare')),
  status TEXT NOT NULL CHECK(status IN ('queued','building','live','failed')),
  url TEXT NOT NULL DEFAULT '',
  commit_sha TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  triggered_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX project_deployments_project ON project_deployments(project_id, created_at);
