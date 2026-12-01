PRAGMA foreign_keys = ON;

CREATE TABLE project_members (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('editor','viewer')),
  added_at INTEGER NOT NULL,
  added_by TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY(project_id, user_id)
);
CREATE INDEX project_members_user ON project_members(user_id);

CREATE TABLE project_invites (
  token_hash TEXT PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  email TEXT COLLATE NOCASE,
  role TEXT NOT NULL CHECK(role IN ('editor','viewer')),
  expires_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  accepted_at INTEGER,
  created_by TEXT NOT NULL REFERENCES users(id)
);
CREATE INDEX project_invites_project ON project_invites(project_id, expires_at);

CREATE TABLE project_chat (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX project_chat_project ON project_chat(project_id, created_at);
