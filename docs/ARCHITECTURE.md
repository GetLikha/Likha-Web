# Architecture

## Decision 001: retain the editor engine; stage the platform migration

Silex V3 at b159d24303b64923157ec77eaf68122a29e4ed46 is a TypeScript/pnpm monorepo. `editor/` uses GrapesJS and first-party plugins; `server/` uses Express, filesystem APIs, cookie sessions and connectors; `common/` contains shared types; `grapesjs-plugins/` contains plugin source; `desktop/` and `server-rust/` support Tauri/Rust. The `silex-dashboard` submodule is a separate upstream web dashboard. Existing styles, pages, components, CMS, publishing transformers and connectors are valuable assets, not a reason to rewrite the engine.

A conventional Express/filesystem server is not a Cloudflare Worker. 0.1.0 therefore builds a separate static entry point at `editor/vibe/index.ts`, sharing GrapesJS plus Silex's blocks, body selector remapping, semantic traits and CSS properties. It does not import the legacy editor bootstrap, login/session code, AI-capabilities plugin or desktop MCP.

The legacy source remains available for comparison and later adaptation. Only the Vibe build is the supported default. No framework migration was needed.

## Local data flow

```text
Editor interaction → GrapesJS component/CSS/page model
  → update event → one-second debounce → validated project snapshot
  → IndexedDB read/write transaction
      compare expected revision
      write current project + immutable recovery revision
      prune revisions older than last twenty
  → show saved status only after transaction completion
```

`ProjectStore.save` checks the revision inside the same IndexedDB transaction as the write. Concurrent tabs cannot both accept the same revision. A conflict stops the overwrite and asks the user to export and reopen. Save promises are serialized. An edit made during a save remains dirty and is saved subsequently. Before project switching and on visibility changes the app attempts a save; navigation with unsaved work prompts the browser. Transactions protect against partial database writes; independent exports protect against browser eviction/device loss. Local history is bounded and shares the same storage failure domain.

The version-1 export envelope is `{format: "silex-vibe", version: 1, name, data}`. `data` is GrapesJS project data, including pages, CSS, assets and symbols. Imports create new projects, retaining existing ones. Unknown versions are rejected without mutation. No unsupported schema is silently migrated. The earliest local development template with raw CSS text is parsed by GrapesJS on opening; future migrations require explicit versioning and fixtures.

HTML export and preview both use `getHtml({component})` and `getCss({component})` for the page's main component. ZIP export extracts embedded raster images, preserves editable JSON separately, and exports the first page as `index.html`. Remote media remains remote. Links to additional pages use the filenames shown in Pages. This edition does not automatically rewrite arbitrary links. Forms require a portable backend.

## Decision 002: progressive disclosure over incompatible modes

Guided and advanced controls edit exactly the same GrapesJS project. Advanced control disclosure changes UI visibility, not model serialization. Switching modes must not strip styles, component links or page data. Guided mode currently focuses on a simpler set of controls; it is not yet a separate guided onboarding wizard.

## Decision 003: scripts stay disabled in 0.1.0

The editing frame needs parent DOM access for WYSIWYG manipulation. It is sandboxed with `allow-same-origin` and **without** `allow-scripts`; the frame document also denies scripts through CSP. Structural project validation and DOMPurify reject executable HTML, dangerous URL/attribute forms and custom component scripts before model loading. The built-in parser rejects unsafe attributes. Preview has an opaque origin, no same-origin permission, and a CSP permitting only the fixed first-party navigation script. Its constrained message bridge checks source window, null origin, a current per-preview token, exact event type and an active-project page allowlist. It cannot invoke arbitrary editor commands. User-authored scripts remain rejected.

Never add `allow-scripts` to the same-origin editor frame. Full custom JavaScript requires a separate preview hostname without platform cookies, a constrained `postMessage` protocol with origin/source checks, and browser security tests. No security guarantee is inferred from a hidden URL or a client-side permission check.

## Hosted architecture principles (partly implemented, see Decision 005)

- Static editor/dashboard assets are served by the same Worker as the API (Workers static assets). Static asset requests do not invoke Worker code and do not count against Worker request quotas; only `/api/*` runs the Worker first. Lazy-load the editor outside public/authentication pages.
- Workers use Web Crypto and Fetch APIs; do not run the Express app unchanged.
- D1 stores users, hashed expiring challenges, hashed session tokens, invitation redemptions, project ownership/revisions, encrypted integration references and sanitized audit events. Every lookup/mutation scopes the record to the authenticated owner server-side.
- A separate auth service boundary implements Brevo passcodes, cooldowns and rate limits. Registration mode and invitation approval checks apply to every identity provider, including Google OAuth. Registration disablement and sign-in maintenance are separate flags.
- Sensitive administrator routes at `/asensado/admin` require server-side role checks and fresh step-up verification. The path is not a security control.
- Provider tokens use authenticated encryption, a versioned Worker secret key and documented rotation. OAuth publishing connections never become Silex Vibe login identities.
- D1 project metadata is separate from generated deployment files. Large project/assets storage needs an evaluated, approved solution; D1's row limit is not a large-file store. R2 has potential overage charges and is not activated.
- Resource counters use actual provider reset periods and conservative application-side estimates. The owner contract (2026-11-30) sets the thresholds: warning at 70 %, critical at 75 %, and nonessential operations paused before 80 % of each free quota. Saving, recovery and authentication take priority over nonessential operations. See Proposal 008.
- Publishing should use users' hosting accounts. Durable idempotent job records prevent duplicate deployments; status remains pending until the provider confirms completion. Heavy transformations belong in browser/Actions rather than a 10 ms Worker free CPU budget.

Each proposed boundary requires authentication, tenant isolation, abuse, outage and credential-revocation tests before the hosted beta can open.

## Decision 004: homepage, local content collections and shared layouts

The public homepage is a separate webpack entry; it does not import GrapesJS. `/editor` serves the editing shell. The homepage offers actual starter entry points and describes the future community-template gallery as planned, without a nonworking gallery control.

`shared-layout.ts` turns the first page's existing navigation/header and footer into GrapesJS symbols, or supplies simple defaults. Each regular and CMS detail page gets one linked instance. New pages receive the same symbols. Shared root instances are protected from accidental deletion/movement; their contents and styling remain editable. Existing unrelated page-specific layouts are not silently erased during import.

The simple CMS is browser-local, not a hosted database. `vibeCms: {version: 1, collections}` is attached through GrapesJS's official `project:get`/`project:load` hooks, so editable backups and recovery history include content as well as design. Fixed fields are title, slug, summary, plain-text body, optional image and inclusion/draft state. Up to twenty collections, 200 entries total and 100 total generated/manual pages are supported, subject to the 8 MiB project limit.

Published/included entries generate explicit static pages with IDs combining a validated collection prefix and URL slug. Collisions and unsafe image URLs are rejected before mutations. Collection-list components carry `vibeCollectionId` bindings; content changes regenerate their children. Every generated value is escaped as text; the CMS does not interpret user HTML. Drafts do not generate website pages/list cards but remain in editable backups. ZIP users must keep the editable project file private.

Generated text and collection-list children are locked against direct canvas edits so regeneration cannot silently erase hand-edited copy. Detail-page content is edited through CMS; the shared site header/footer remain editable. CMS operations checkpoint the current project, validate before mutation, keep a rollback snapshot, regenerate within an undo pause, and save a new revision. Canvas undo starts fresh after a CMS operation; full-project recovery history restores both content and design. This is documented in the CMS controls rather than pretending metadata changes participate in canvas undo.

No CMS endpoint, hosted collaboration, form submission backend, arbitrary custom field schema, scheduled publication, relational collections or remote CMS account has been fabricated. Those require subsequent platform work.

CMS detail updates replace only the marked managed body and preserve additional hand-authored sections. Changing a slug reuses the same entry-linked page model while updating its ID/filename. Shared footers are kept at the end of each page. Regression coverage and a browser check verify that a designed section survives subsequent content updates.

## Decision 005: same-origin Worker + D1 platform (implemented, not deployed)

Recovered from the interrupted Codex working tree and committed on `antigravity/platform-foundation` (`eff3ef3`, `999ef59`).

```text
Browser (dist/vibe static assets) ── same origin ──► Worker server/vibe/index.ts
  editor/vibe/platform-client.ts                      ├─ /api/config, /api/auth/*  (auth.ts, session.ts, crypto.ts)
    GET /api/config → mode 'cloud' | static 'local'   ├─ /api/projects/*           (projects.ts)
    ProjectRepository: ProjectStore (IndexedDB)       ├─ /api/admin/*              (role + fresh-auth checks)
                     | CloudRepository (fetch)        └─ scheduled cron: expire sessions/challenges/rate rows
                                                      D1 binding DB (migrations/0001_platform.sql)
```

- **Routing**: one `fetch` handler with explicit path and method matching. Requests to any origin other than `APP_ORIGIN` are rejected. Non-GET requests need a matching `Origin` and `Sec-Fetch-Site`. Authenticated writes also need `X-Vibe-Csrf` (an HMAC of the session token). `X-Vibe-Account` detects a session that switched in another tab.
- **Sessions**: 32-byte random tokens in a `__Host-` cookie (HttpOnly, Secure, SameSite=Lax). D1 stores only the SHA-256 hash. 7-day expiry, at most 5 sessions per user. A fresh login (15 min) is required for admin writes, logout-others and account deletion.
- **Rate limiting**: fixed windows in the `rate_limits` table, keyed by an HMAC of the logical key, with an atomic `INSERT … ON CONFLICT DO UPDATE … WHERE used<?`.
- **Projects**: the owner is checked in every query (`WHERE id=? AND owner_id=?`). Saves are a single `DB.batch` that (1) conditionally updates or inserts the project row when the expected revision matches **and** the site and storage quotas allow it, (2) inserts the version row tied to a random `operation_id`, (3) inserts ≤32 000-char chunks (surrogate-safe), and (4) prunes versions beyond 10. If the first statement changes nothing, the save returns 409 and nothing is overwritten. Server-side validation mirrors the browser project validation: depth/size limits, prototype keys, executable tags/attributes/URLs, and an HTMLRewriter scan of embedded markup.
- **Data model**: `users`, `identities`, `sessions`, `beta_invites`, `email_challenges`, `oauth_states`, `rate_limits`, `projects`, `project_versions`, `project_chunks`. Deleting a user or project cascades to its rows.
- **Known structural limits**: `projects.id` is a global primary key, so a client-chosen id that collides with another user's project returns 409. Clients use random UUIDs, and the response reveals only that the id exists. Ownership is single-user; collaboration (Proposal 006) needs a new `project_members` table and must replace every `owner_id=?` check with a membership/role check in a single helper.

## Proposal 006: real-time collaboration (M3, not implemented, needs owner review)

Requirement: several accounts edit one site at the same time without silent overwrites, with server-enforced roles and presence. The design must fit free tiers.

Options evaluated (2026-11-30):

| Option | Fit | Cost/limits | Verdict |
| --- | --- | --- | --- |
| Polling D1 with revision merge | No true live editing. Polling spends D1 reads and Worker requests continuously | 100k Worker req/day is exhausted quickly by polling | Reject |
| Yjs CRDT document mirroring the whole GrapesJS project | Strong convergence, mature library (MIT) | Mapping the GrapesJS component tree to Y types is a large integration and adds ~70 KB to the editor bundle | Candidate |
| Server-sequenced operations in one **Durable Object per project** (SQLite storage), WebSocket hibernation | Simple authority model: the DO orders component-level ops (add/remove/move/attr/style/text), rejects stale ops, and broadcasts | SQLite-backed DOs are available on Workers Free (verify at provisioning). Each WebSocket message counts as a request against the 100k/day free allowance, so ops must be batched (≈250–500 ms) and idle sockets must hibernate | **Recommended**, possibly combined with Yjs only for rich-text fields |

Recommended design: the Worker authenticates the upgrade request (session cookie + origin + membership role) and forwards it to `PROJECT_ROOM.idFromName(projectId)`. The DO holds the latest snapshot plus an op log since the last checkpoint and persists checkpoints to D1 through the existing versioned save path. That keeps one source of truth for history, export and backups. Viewers receive ops but their writes are rejected server-side. When a member is revoked, the room is notified and closes that member's sockets. Presence (avatars, selected component) is ephemeral DO memory, never persisted or exported. Budget: per-room message rate caps, and the room refuses new connections when the global usage gate (Proposal 008) is critical.

## Proposal 007: direct publishing (M4, not implemented, needs owner review)

- **Output**: reuse `site-export.ts` to build the same static files as the ZIP, in the browser. This keeps the heavy CPU work off the 10 ms free Worker budget.
- **GitHub**: preferred: a GitHub App owned by the operator (free), installed by each user on chosen repositories with `contents:write` only. Alternative: the user pastes a fine-grained PAT scoped to one repository. The app commits through the Git Data API (blobs → tree → commit → ref update, guarded by the expected parent SHA, so an existing branch is never overwritten silently).
- **Cloudflare Pages**: Direct Upload via the user's own account API token (`Pages:Edit` on their account). The Cloudflare API does not allow browser CORS, so the Worker proxies the upload. File hashing happens in the browser, and the Worker only streams to the API, within 50 subrequests per invocation on Free (batched uploads). Status comes from the deployment API, and rollback uses the Pages rollback endpoint.
- **Credentials**: AES-GCM with a versioned key derived from a dedicated `INTEGRATIONS_KEY` secret, stored per user/connection in D1, never returned to the browser after creation, and revocable. A publishing connection is never a login identity.
- **Safety**: a `deployments` table with idempotency key, target binding (repo or Pages project fixed per site after first publish), status reported by the provider, and the error text stripped of secrets.

## Proposal 008: free-tier usage monitoring (M5, not implemented)

Verified free-plan figures (Cloudflare docs, 2026-11-30; re-verify before provisioning): Workers 100 000 requests/day and 10 ms CPU/request; D1 5 M rows read/day, 100 k rows written/day, 500 MB per database, 5 GB per account; Durable Objects (SQLite) 100 000 requests/day and 13 000 GB-s/day; 50 subrequests per invocation.

- **Source of truth**: the Cloudflare GraphQL Analytics API (Workers invocations/CPU, D1 rows read/written, storage), polled by the existing daily cron, moved to hourly. This needs an owner-created **read-only analytics API token** stored as a Worker secret. Without it, the system falls back to app-side counters, which are estimates and are labelled as such in the admin view.
- **App-side counters**: the existing `rate_limits` mechanism counts saves, emails and auth starts per day. Write amplification is one row per operation, so the counters themselves must stay small.
- **Gate**: a cached `usage_state` (ok / warn ≥70 % / critical ≥75 % / paused ≥80 % projected) read once per request from memory or a single D1 row. In the paused state the Worker refuses nonessential operations (new projects, invitations, publishing, collaboration sessions) with a clear 503 message, and keeps sign-in, save of existing work and export working. The admin console shows each metric, its source (API vs estimate) and when it was last refreshed.
- **Honesty rule**: no metric is presented as real-time when it is polled. Metrics with no API stay "unmonitored" in the UI and docs.
