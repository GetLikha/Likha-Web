PRAGMA foreign_keys = ON;
CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','user')) DEFAULT 'user',
  status TEXT NOT NULL CHECK(status IN ('approved','blocked')) DEFAULT 'approved', created_at INTEGER NOT NULL
);
CREATE TABLE identities (
  provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(provider,subject), UNIQUE(provider,user_id)
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE beta_invites (
  token_hash TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, email TEXT COLLATE NOCASE, max_uses INTEGER NOT NULL CHECK(max_uses BETWEEN 1 AND 20),
  uses INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL REFERENCES users(id)
);
CREATE TABLE email_challenges (
  id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE, code_hash TEXT NOT NULL, invite_hash TEXT NOT NULL, browser_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL, consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX challenges_expiry ON email_challenges(expires_at);
CREATE TABLE oauth_states (
  state_hash TEXT PRIMARY KEY, browser_hash TEXT NOT NULL, verifier TEXT NOT NULL, nonce TEXT NOT NULL,
  invite_hash TEXT NOT NULL, user_id TEXT, purpose TEXT NOT NULL DEFAULT 'login', expires_at INTEGER NOT NULL
);
CREATE INDEX oauth_expiry ON oauth_states(expires_at);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, used INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX rate_expiry ON rate_limits(expires_at);
CREATE TABLE projects (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, revision INTEGER NOT NULL, updated_at TEXT NOT NULL, operation_id TEXT NOT NULL,
  overview_heading TEXT NOT NULL DEFAULT '', overview_excerpt TEXT NOT NULL DEFAULT '', page_count INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX projects_owner ON projects(owner_id,updated_at);
CREATE TABLE project_versions (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, revision INTEGER NOT NULL,
  name TEXT NOT NULL, updated_at TEXT NOT NULL, bytes INTEGER NOT NULL, operation_id TEXT NOT NULL UNIQUE,
  PRIMARY KEY(project_id,revision)
);
CREATE TABLE project_chunks (
  project_id TEXT NOT NULL, revision INTEGER NOT NULL, part INTEGER NOT NULL, content TEXT NOT NULL,
  PRIMARY KEY(project_id,revision,part),
  FOREIGN KEY(project_id,revision) REFERENCES project_versions(project_id,revision) ON DELETE CASCADE
);
