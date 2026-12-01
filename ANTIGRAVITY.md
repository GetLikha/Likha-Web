# Silex Vibe — Antigravity developer handoff

**Prepared:** 2026-11-30
**Repository:** `Asensado/Silex-Vibe`
**License:** GNU AGPL-3.0-only (inherited from Silex; preserve upstream notices)

## 0. Permanent operating rules (owner contract, 2026-11-30)

Read this section, then [`docs/DEVELOPMENT_STATUS.md`](docs/DEVELOPMENT_STATUS.md), at the start of **every** session. Do not assume earlier conversation context is still available. The full milestone plan is [`docs/ROADMAP.md`](docs/ROADMAP.md) and the technical design is [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

**Goal.** Ship **Likha Web** 1.0 (formerly Silex Vibe; part of the Likha online presence suite at `getlikha.com`): a stable, secure, lightweight, responsive visual website builder with core Webflow-class editing, multi-user collaboration, and direct GitHub + Cloudflare Pages publishing. Milestones M1→M6 run in order. Do not rebuild what exists. Keep backward compatibility for existing IndexedDB projects and `.silex.json` (`format: "silex-vibe"`) imports alongside `.likha.json` (`format: "likha-web"`).

**Free operation (hard rule).** No paid infrastructure, paid APIs, subscriptions or services that require billing, unless the owner approves explicitly. Prefer free/open-source/self-hostable options. Treat 80 % of every Cloudflare free quota as the operational ceiling: warn at 70 %, critical at 75 %, pause nonessential work before 80 %. Verify quota figures against current Cloudflare docs and never invent them. Never claim a metric is monitored when no API provides it.

**Requires owner approval first.** Production deploys; any Cloudflare production change; production D1 changes or data deletion; billing/paid plans/purchases; Google OAuth production credentials or redirect URIs; external account permissions; exposing private data; destructive migrations; deleting projects or user data; irreversible architecture/infrastructure changes; merging into `main`. Prepare scripts, migrations and instructions in advance, then stop and give exact manual steps.

**Git.** Never force-push, rewrite history, delete branches, overwrite unrelated work or commit secrets. Inspect staged changes before every commit. Use Conventional Commit messages on feature branches. In the agent sandbox `.git` is read-only, so Git writes need the owner's per-command approval.

**Testing by hand (AGENTS.md, takes precedence).** Automated tests do not replace a human test. Before pushing anything, give the owner concrete hand-test scenarios, including odd values (empty, zero, text in number fields, huge numbers). Push only after the owner has tested the latest change. Never drive the editor with Playwright/MCP to produce screenshots, never fake test values, and never write "tested" unless the owner tested. After any later change, ask for a new test.

**Security.** Enforce authorization server-side in one place per resource type. Tenant isolation is mandatory: no URL, id or request manipulation may reach another user's project. Never weaken origin/CSRF/session/validation checks to make a feature work. Never log or expose secrets. Never add `allow-scripts` to the same-origin editor canvas.

**Efficiency.** Use one primary agent. Make targeted searches and edits. Run the full check suite at milestone checkpoints and after cross-cutting changes. Use `npm run <script>` if `pnpm` is not on PATH. Wrangler in the sandbox needs `XDG_CONFIG_HOME=/tmp/wrangler-cfg WRANGLER_LOG_PATH=/tmp/wrangler-logs`.

**End of every session.** Update `docs/DEVELOPMENT_STATUS.md`: completed/incomplete work, blockers, decisions, test results, next task, and the last verified commit. Make sure the docs match the repository.

> Sections 1–11 below are the original Codex handoff (2026-11-30). They are kept as history. Where they say the platform work is "local only / uncommitted", that is outdated: on 2026-11-30 it was committed locally to branch `antigravity/platform-foundation` (`eff3ef3`, `999ef59`, `c387323`). It has not been pushed yet, pending the owner's hand test.

## How this handoff was reconstructed

This handoff combines the conversation history available in the current Codex thread, the original project brief preserved at `docs/PROJECT-BRIEF.md` (also supplied as an attachment), repository documentation, Git history, and a read-only inspection of source/configuration. There was no separate Codex execution transcript, Cloudflare account view, Google Cloud project view, Brevo account view, or deployment log available. Items below distinguish the checked-in baseline from changes visible only in the interrupted local working tree. Do not infer that a feature is deployed or production-ready because its source exists locally.

## 1. Project overview and product direction

Silex Vibe is Asensado's free, open-source website builder based on the Silex V3 codebase. The product direction is professional visual editing comparable in capability to Webflow, beginner-friendly flows reminiscent of Wix, and an open-source, approachable feel. The UI references discussed by the user include Webflow's editing sidebars, Penpot's project dashboard, and polished Apple-like visual details. These are visual/product references; do not copy proprietary assets, branding, or exact layouts.

Product requirements recovered from the brief and conversation:

- Keep the product free to use and operate on free service tiers for now. No subscriptions, paid infrastructure, overage exposure, AI features, or hidden simulated integrations.
- Prioritize security/privacy, stability/data protection, working WYSIWYG editing, performance, responsive UX, then auth/project management and publishing.
- Preserve Silex/GrapesJS rather than replacing the editor engine without evidence that a focused integration cannot work.
- The editor has a left tools/navigation rail, a central editable canvas, a right-side style/settings inspector, and a top action bar. Make the controls work, provide accessible alternatives for touch, and avoid mobile horizontal overflow.
- The account home should show a user's sites and starter templates. A public community template gallery is a later idea. Organizations are explicitly much later.
- A simple CMS and project version history are desired. Local CMS/history are in the baseline; hosted project history appears in the local, uncommitted platform work described below.
- Live multi-user collaboration (email invitations, presence/avatar display, remote cursors/selections and chat) is a future release, not present functionality. Google Drive project storage/version support was discussed as a future optional integration; it is not implemented.
- GitHub/Cloudflare website publishing is a product goal, distinct from deploying the Silex Vibe app itself. Neither publishing connector is implemented.
- The user owns Cloudflare access and explicitly said the assistant has no Cloudflare account access. Google OAuth, Cloudflare deployment, and provider credentials must be configured by the owner. Never ask for or commit secret values.

The original, more detailed requirements and release sequence remain in `docs/PROJECT-BRIEF.md`. Preserve that source of intent and update it deliberately if the owner changes priorities.

## 2. Architecture and technology stack

### Upstream foundation

This repository is a fork of Silex V3. The committed baseline retains the upstream TypeScript/pnpm monorepo, GrapesJS integration and first-party plugins, Express server, shared types, Rust/Tauri desktop code, and upstream documentation/history. `docs/upstream/` retains upstream documentation. Much of the repository is inherited; do not describe all of it as newly written Silex Vibe code.

The legacy Express/filesystem server is not a Cloudflare Worker. The Vibe web build is a separate entry point and must not accidentally pull in the legacy server, filesystem connectors, desktop MCP, or upstream AI-capabilities code. Keep upstream build paths usable where practical and preserve original copyright/license notices.

### Vibe browser application

- TypeScript, SCSS, EJS templates, Webpack, GrapesJS and the retained Silex/GrapesJS integrations.
- `editor/vibe/` is the focused Vibe homepage, designer, project format/store, CMS, shared layouts, templates, dashboard/auth screens and UI components.
- `webpack.vibe.config.js` defines the Vibe browser build. `scripts/build-vibe.mjs` builds into `dist/vibe/`; `scripts/serve-vibe.mjs` serves the local Vibe build on loopback (default port 6805).
- Local projects use IndexedDB. The versioned editable-project envelope is `{ format: "silex-vibe", version: 1, name, data }`, with GrapesJS data in `data`.
- The local CMS stores `vibeCms` data in the GrapesJS project and exports static pages. CMS content is plain text and should remain escaped; it is not an HTML execution feature.
- Exported websites are portable static output and do not require a Silex Vibe account/runtime. Editable project backups are private source files and should not be published alongside the public site.

### Optional cloud platform (local working tree only at interruption)

The interrupted working tree adds a separate Cloudflare Worker API under `server/vibe/`, D1 persistence, static-asset binding, and a cloud-aware browser repository adapter. The intended cloud deployment is same-origin: one Worker serves both the static app and `/api/*`, with D1 bound to the Worker. This avoids cross-site auth cookies and broad CORS. Cloudflare Pages static upload alone does not provide this backend.

The cloud adapter selects local browser storage for static mode and the API-backed repository when `/api/config` identifies the Worker edition. The Worker uses Fetch/Web Crypto/Workers APIs; it is not the retained Express app running unchanged.

## 3. Upstream vs Silex Vibe work

### Inherited/retained upstream

- Root monorepo structure, upstream `editor/`, `server/`, `common/`, `grapesjs-plugins/`, `desktop/`, `server-rust/`, and the `silex-dashboard` submodule.
- GrapesJS and existing Silex plugins/integrations; existing project, page, style and CMS source used as compatibility references.
- Upstream history begins at the grafted commit `b159d24` (full upstream commit is recorded in `docs/ARCHITECTURE.md`).
- `LICENSE`, source notices, contributor information and preserved upstream docs/history.

### Silex Vibe work already committed on the inspected baseline

The local branch at handoff start was `codex/foundation`, at `f7586a40fcc33f4f9c7afabe27870a3cf9d4c1b4`, the same commit as the then-local `origin/main` and `origin/codex/foundation` refs. The visible Vibe commits include:

- `3852a40` — initial Vibe homepage/editor, local CMS direction and isolated browser entry.
- `0807028` — sidebar refinement and SVG icon replacement.
- `afd8a58` — canvas fit refinements and workspace docs.
- `1da4e57` — alpha.1 release preparation.
- `a0f87f7` — local storage initialization and test isolation fixes.
- `f23abc8` — Cloudflare Pages `/editor` canonical redirect loop fix.
- `f7586a4` — account dashboard and future collaboration roadmap.

`README.md` refers to a `v0.1.0-alpha.2` static web ZIP/release. A local tag listing was empty at inspection, so the actual remote release/tag state was not independently verified. The user previously reported that `https://silex-vibe.pages.dev/editor` showed an unavailable-page response. Commit `f23abc8` addresses the redirect loop in source; do not assume the live Pages project has received that build.

### New work visible only in the interrupted local working tree

At inspection, a substantial set of application, dependency, CI, and documentation changes were modified or untracked. They were not committed. The intended handoff commit stages **only this `ANTIGRAVITY.md` file**, so these changes will not be available in a fresh GitHub checkout of the handoff branch. Preserve this local checkout; do not reset, clean, stash destructively, or assume the new branch contains the work.

The local-only work includes:

- New dashboard, sign-in and admin screens: `editor/vibe/{dashboard,signin,admin}.{ejs,scss,ts}` plus `dashboard-data.ts` and its tests.
- A cloud/local repository adapter and tests: `editor/vibe/platform-client.ts`, `platform-client.test.ts`, and changes to `project-store.ts`.
- A reusable Ctrl/Cmd+K command palette and theme helpers under `editor/vibe/ui/`.
- Dashboard template/site actions and changes in `editor/vibe/index.ts`, `home.*`, `templates.ts`, icons, styles and Webpack entries.
- Worker authentication, session, project API and types under `server/vibe/`; D1 migration `server/vibe/migrations/0001_platform.sql`.
- `wrangler.platform.jsonc`, `tsconfig.platform.json`, `scripts/test-platform.mjs`, `docs/PLATFORM-SETUP.md`, and `docs/platform.env.example`.
- Changes to `package.json`, `pnpm-lock.yaml`, `.github/workflows/ci.yml`, build/serve/benchmark scripts, `CHANGELOG.md`, and `docs/DEVELOPMENT.md`/bundle benchmarks/export tests.

This distinction is critical for the Antigravity transition: the pushed handoff branch is documentation-only by request. It does not transfer those local source changes to another machine. The owner must preserve or separately move/review/commit that working tree before relying on it in a clean Antigravity clone.

## 4. Features and implementation status

### Present in the committed local-edition baseline

- Responsive homepage and separate visual editor route.
- GrapesJS canvas with pages, layout/style controls, layers, responsive viewports, editing actions and SVG icons.
- Local templates/sections, shared linked header/footer layouts, project import/export and static ZIP output.
- Browser-local CMS collections/entries with static detail/list generation, drafts and plain-text content.
- IndexedDB autosave, revision conflict checks and bounded local recovery history.
- Mobile panel/overlay behavior, light/dark theme, constrained preview and script-disabled editor canvas.
- Static Cloudflare Pages can host the built browser application, but does not provide account identity or shared storage.

Consult `README.md`, `docs/ARCHITECTURE.md`, `docs/VALIDATION.md`, and `SECURITY.md` for the committed-edition details and boundaries.

### Present only in the interrupted working tree; needs careful review and commit

- Account dashboard with project/template cards, local/cloud selection, project history view, import/delete/template starts and account controls.
- Sign-in experience for email verification codes and Google OAuth; an admin view for users/invitations/usage.
- Ctrl/Cmd+K search/command palette for pages, editor settings/features and actions.
- Worker API and D1-backed account/projects/version history.
- Local Miniflare/workerd/D1 test script with mocked Google/Brevo HTTP.
- Worker dry-run build and expanded checks wired into the modified package/CI configuration.

Previous conversation notes say the dashboard/editor/command palette were opened locally in a browser, a starter site was created, version history displayed, and the palette opened inspector properties; a 320–390 px layout smoke check found no document-width overflow. Those were local UI observations, not a production deployment or broad cross-browser acceptance. Recent source changes occurred after some earlier test runs; rerun current checks before release.

The uncommitted setup guide describes current API/setup behavior more fully than the baseline README, which still says the account dashboard/auth/backend are not implemented. Reconcile README, security policy, validation record, screenshots, changelog and release notes after the source work is deliberately preserved and reviewed.

### Not implemented or explicitly deferred

- Real Cloudflare Worker/D1 deployment, authenticated domain, live database ID, secrets, backups/restore rehearsal, provider account verification and operational monitoring.
- Real Google OAuth client setup/consent and provider login on a deployed origin.
- Real Brevo sender, domain authentication, API key and email delivery.
- Live collaboration: project-member permissions, email invitations for collaborators, simultaneous edit reconciliation, presence/cursors, chat and durable collaboration history.
- Google Drive connector or Drive-hosted user project files. Current Google sign-in scope is only `openid email`, with no Drive permission.
- Direct publishing from Vibe to GitHub or Cloudflare Pages; user hosting OAuth/apps/tokens, deployment jobs, status and history.
- Public community template gallery, organizations/teams, paid features/tiers, AI features, arbitrary user JavaScript, form submission backend, or proprietary runtime.
- Independent security audit, real multi-user/browser/device acceptance, provider outage/restore tests, and production readiness approval.

The Worker config explicitly returns `driveEnabled`, `collaborationEnabled`, and `publishingEnabled` as false. Preserve honest feature flags and status text until the implementations exist.

## 5. Authentication, APIs and D1 data model

These details describe source visible only in the local working tree at interruption; verify it before adopting it.

### Authentication flows

- Email login uses a short-lived eight-digit code delivered through Brevo. The server stores a keyed hash, binds the challenge to a browser cookie, enforces expiry/attempt limits/cooldowns and returns a generic start response to reduce account enumeration.
- Google login requests only `openid email`. The Worker uses OAuth state, nonce and PKCE, exchanges the code server-side, and validates signature/JWKS, issuer, audience, expiry/age, nonce and verified email. Existing email accounts are not auto-linked; linking is explicit from account settings and checks ownership.
- New registration can be invite-only (default), public, or disabled. The configured bootstrap email can become the first admin only after verifying that address and only when no administrator exists.
- Sessions are random opaque values; D1 stores their hashes. HTTPS cookies are host-only, `HttpOnly`, `Secure`, `SameSite=Lax`, and expire after seven days. The code retains at most five sessions/user. Writes require same-origin checks and CSRF token validation.
- Admin changes/account deletion require a session authenticated within 15 minutes. The self-service account deletion requires the exact email and protects the bootstrap administrator account. Logout-other-sessions is available.
- Do not treat the admin URL as authorization; all admin access is checked server-side.

### Worker routes found in source

- `GET /api/config`
- `POST /api/auth/email/start`, `POST /api/auth/email/verify`
- `GET /api/auth/google/start`, `GET /api/auth/google/callback`
- `GET /api/session`, `POST /api/auth/logout`, `POST /api/auth/logout-others`
- `DELETE /api/account`
- `GET /api/projects`; `GET/PUT/DELETE /api/projects/:id`; `GET /api/projects/:id/history`; `GET /api/projects/:id/versions/:revision`
- Admin-only `GET /api/admin/overview`, `GET/POST /api/admin/invites`, `DELETE /api/admin/invites/:id`, and `PATCH /api/admin/users/:id`.

All write requests must have the configured origin, a valid CSRF token, and the account binding when supplied by the client. Project reads/writes/deletes scope to the authenticated owner. Saves use expected revisions and operation IDs, store document chunks, keep a bounded snapshot history, and enforce document/site/storage/request limits. Do not weaken these checks when adding routes.

### D1 migration `0001_platform.sql`

Tables: `users`, `identities`, `sessions`, `beta_invites`, `email_challenges`, `oauth_states`, `rate_limits`, `projects`, `project_versions`, and `project_chunks`. Foreign keys cascade account/project deletion; indexes support session/challenge/OAuth expiry cleanup and owner project listing. There is only an initial migration in the working tree, not a live deployed schema. Any future schema evolution needs a new migration, staged backup/restore validation, and compatibility plan—never edit the already-applied migration as if no database existed.

### Provider configuration names (names only; no values)

Worker variables include `APP_ORIGIN`, `ENVIRONMENT`, `REGISTRATION_MODE`, `MAX_USERS`, `MAX_SITES_PER_USER`, `MAX_STORAGE_BYTES`, `EMAIL_DAILY_LIMIT`, and `BOOTSTRAP_ADMIN_EMAIL`. Secret bindings include `AUTH_SECRET`, `GOOGLE_CLIENT_SECRET`, and `BREVO_API_KEY`; `GOOGLE_CLIENT_ID` and `EMAIL_FROM` are non-secret configuration. `docs/platform.env.example` is placeholder-only. Production credentials belong in Cloudflare secret storage, never source, frontend bundles, URL parameters or chat.

## 6. Deployment and integration status

### Static Pages edition

The static edition serves the homepage/editor/dashboard shell and stores projects in that browser's IndexedDB. It has no real sign-in, multi-user database, shared cloud autosave or provider publishing. Uploading the web ZIP to Cloudflare Pages does not deploy the Worker or create D1. Browser data is origin/device-specific.

The user previously selected `silex-vibe.pages.dev` and reported the `/editor` URL unavailable. Source includes a committed redirect-loop fix, but no current Cloudflare URL, deployment state, or uploaded artifact was verified. The owner controls Cloudflare; the coding agent has no access.

### Worker + D1 edition (not deployed)

The interrupted working tree contains `wrangler.platform.jsonc`. It names `silex-vibe-platform`, binds static files from `dist/vibe`, routes `/api/*` through the Worker, configures a daily cleanup cron, and has a zero UUID placeholder for the D1 database. The placeholder is not a real resource. The setup guide is `docs/PLATFORM-SETUP.md` (local/untracked at interruption).

Owner-operated outline, after preserving/reviewing the source and checking the current provider Free plan:

1. Use the owner's existing Cloudflare Free account; do not activate Workers Paid, R2 or any service that can create charges without explicit approval.
2. Create D1 `silex-vibe-platform`; copy its returned ID into `d1_databases[0].database_id` locally. Choose the real HTTPS app origin and configure `APP_ORIGIN`, `ENVIRONMENT=production`, invite registration, and the exact owner bootstrap email.
3. Apply `server/vibe/migrations` to the intended remote database using `wrangler d1 migrations apply ... --remote --config wrangler.platform.jsonc`.
4. Build and deploy with `pnpm build` and `pnpm exec wrangler deploy --config wrangler.platform.jsonc`. This is a Worker deployment, not a static Pages ZIP upload.
5. Set a new high-entropy `AUTH_SECRET` using `wrangler secret put`; set the Google/Brevo secrets only when those providers are configured by the owner. Keep each OAuth redirect exactly `https://<app-origin>/api/auth/google/callback`.
6. Check `/api/config`, sign in with the bootstrap identity, reach `/asensado/admin/`, issue a beta invitation, test two-account ownership isolation, actual save/reopen/history/restore/export, and confirm provider settings/limits before inviting users.

Use the full `docs/PLATFORM-SETUP.md` when present. Provider interfaces, prices/limits, consent requirements and free allowances change; recheck official account documentation and actual account dashboards before provisioning. The app-side caps are conservative safeguards, not a guarantee that an account can never incur charges.

### GitHub and website publishing

The `origin` remote is `https://github.com/Asensado/Silex-Vibe.git`; `upstream` is the Silex Labs repository. The local checkout had `codex/foundation`; origin refs observed were `origin/main` and `origin/codex/foundation` at `f7586a4`. The desired `codex/antigravity-handoff` branch was absent in local refs and a GitHub branch search at handoff time. The GitHub connector is available. No website-publishing connector exists yet. The handoff task itself must only create/push the handoff document branch and must not merge or deploy.

### Brevo

Only the local Worker code has a Brevo transactional-email adapter. No sender domain, SPF/DKIM/DMARC, API key, quota, real delivery or account configuration was verified. Owner must configure a verified sender and conservative send budget. Never log codes, API keys, full provider errors or recipient data.

## 7. Free-tier limits, performance and responsive UX

The recovered requirement is “free for us for now”; keep an easy static/local mode and make hosted limits explicit. The current local setup guide proposes app-side defaults such as 20 users, 3 sites/user (hard max 5), 512 KiB cloud project documents, 10 cloud snapshots/site, 64 MiB aggregate project snapshot payloads, and rate-limited saves/email/auth starts. Static local project size is 8 MiB with 20 history entries. These are source defaults, not current provider quota or verified capacity. Do not market them as guarantees.

The brief asks for fast/lightweight delivery, mobile-first layouts, touch controls, usable editing on phones/tablets, no hover-only controls or accidental overflow. Existing bundle measurements are entry-byte checks, not runtime/perceived performance guarantees. Keep the public homepage and sign-in/dashboard bundles separate from GrapesJS where practical; avoid loading the editor on pages that do not need it. Re-run `pnpm benchmark:bundles` after changing entries/dependencies and explain any significant size increase.

## 8. Security and data safety requirements

Security is the highest product priority. Follow `SECURITY.md`, `AGENTS.md`, `CONTRIBUTING.md`, and the original brief. Never claim a security audit or production readiness without evidence.

- Treat imported/project content as hostile. Preserve size/depth/property validation, prototype-key rejection, executable-element/attribute/URL rejection, DOM sanitization and escape-on-render behavior.
- The editor canvas requires parent DOM access but is sandboxed without `allow-scripts`; its CSP denies scripts. Preview is a separate opaque-origin sandbox with a narrow page-navigation message bridge. Do not add `allow-scripts` to the same-origin canvas. Arbitrary custom JavaScript needs a separate origin, constrained message protocol and adversarial browser testing.
- Never publish editable project JSON alongside public site output. Keep account/session/CSRF/OAuth data out of exports and logs. Use prepared SQL statements and verify owner scope in every private resource operation.
- Preserve origin/CSRF checks, Secure/HttpOnly cookies, single-use expiring auth challenges, OAuth state/nonce/PKCE/JWT validation, invite enforcement across identity providers, rate limits, expected-revision writes and no-silent-overwrite save behavior.
- Keep sign-in/admin role checks server-side. Require recent re-authentication for high-risk actions. Protect the bootstrap administrator.
- Keep external images/URLs deliberate: remote assets can disclose visitor IP to the third-party host. Forms in static output do not submit without an explicitly configured backend.
- Local IndexedDB is not encrypted account storage and shares a browser profile's failure domain. Encourage private project exports and prove recovery before migrations or releases. Do not clear browser storage or production D1 as troubleshooting.
- Never commit credentials, `.dev.vars`, `.env`, Cloudflare bindings/secrets, personal site content, generated `dist/`, or provider tokens. Do not ask the user to paste credentials into the chat.

## 9. Development, tests and source map

### Environment and commands

The documented toolchain is Node.js 24 and pnpm 10.34.4. The workspace has a root `package.json`; use its scripts, not a replacement build system.

```sh
pnpm install --filter @asensado/silex-vibe --frozen-lockfile
pnpm typecheck
pnpm security:secrets
pnpm lint
pnpm test --runInBand
pnpm test:platform          # working-tree Worker/D1 tests, if preserved
pnpm build
pnpm build:platform         # Worker bundle dry run only; never deploys
pnpm benchmark:bundles
pnpm start                  # local Vibe site at http://127.0.0.1:6805
pnpm dev:platform           # local Wrangler/Worker development, if preserved
```

Use `PORT=6806 pnpm start` for an alternate loopback port. The committed local application does not require provider credentials. Upstream commands such as `pnpm build:upstream`, `pnpm start:upstream`, `pnpm build:plugins`, desktop builds and `scripts/ci-rust.sh` are separate; follow `AGENTS.md` and `desktop/README.md` for those areas. Do not edit generated `dist/` or `desktop/dashboard/dist/`.

The repo-local `AGENTS.md` says contributors must use Silex in a browser, propose concrete/manual scenarios, and take their own screenshots before submitting upstream; scripts/screenshots generated by an agent do not substitute for that manual test. It also asks for the relevant upstream-approved issue/discussion link before upstream source changes. The user has previously asked Codex to keep moving without waiting for manual review for this private product, but that does not make automated checks a human test or waive upstream contribution rules. Be clear about which standard applies and never claim a manual test the owner did not perform.

### Useful source map

- `editor/vibe/index.ts`: Vibe editor shell, GrapesJS setup, edit interactions and save coordination.
- `editor/vibe/project-format.ts`, `project-store.ts`: import/export validation, schema and IndexedDB transactions.
- `editor/vibe/cms-data.ts`, `cms.ts`, `shared-layout.ts`: local CMS and linked site-wide layouts.
- `editor/vibe/site-export.ts`, `templates.ts`, `home.*`: static export, starter templates and homepage.
- `editor/vibe/ui/`: inspector, icons, theme and (in local worktree) command palette.
- `editor/vibe/dashboard*`, `signin*`, `admin*`, `platform-client.ts`: account/platform UI (local worktree only at interruption).
- `server/vibe/`: Worker API, auth, crypto/session, project persistence and D1 migrations (local worktree only).
- `webpack.vibe.config.js`: Vibe entry outputs; `webpack.config.js`: upstream browser build.
- `scripts/build-vibe.mjs`, `scripts/serve-vibe.mjs`: Vibe build and local static serving.
- `docs/PROJECT-BRIEF.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/VALIDATION.md`, `docs/DEPLOYMENT.md`, `SECURITY.md`, `CONTRIBUTING.md`, `AGENTS.md`: canonical product/engineering constraints.

### Verification status

Previous Codex context records passing local browser smoke checks and several earlier test/build/lint/typecheck runs, but the latest working tree grew after those runs and the exact final all-check result was not available at interruption. Do not inherit a claim that the current local-only Worker/dashboard changes all pass. Rerun the applicable checks after preserving the tree. `pnpm test:platform` uses local D1/workerd with mocked Google/Brevo calls; it cannot verify real OAuth, email delivery, Cloudflare account limits, deployment, outage behavior or independent security review. `pnpm build:platform` is explicitly a dry run.

## 10. Known inconsistencies, risks and outstanding work

1. **Uncommitted work loss risk:** the current local checkout contains substantial dirty/untracked platform work. The handoff branch intentionally includes none of it. Protect that checkout before moving to a fresh clone or workspace.
2. **Documentation drift:** baseline `README.md`/`SECURITY.md` describe the 0.1 static/local stage, while the new local `docs/PLATFORM-SETUP.md`, version metadata (`0.2.0-alpha.1`) and Worker UI/source describe an in-progress 0.2 platform. Bring docs into alignment only after deciding which source files will be retained and released.
3. **No real cloud verification:** D1 UUID is a placeholder; no Worker, production origin, secrets, Google client, Brevo sender, domain records, deployment, backup, restore or account quota was observed.
4. **Previous Pages issue:** user reported `/editor` unavailable at the selected Pages URL; source fix exists but live production state is unknown.
5. **No collaboration/Drive/publishing:** these are product plans, not unfinished endpoints that may be toggled on. Design their tenant model, key lifecycle, quota, conflict semantics and revocation before implementation.
6. **Production-readiness gap:** tests/mocks and local visual checks are not independent review, real provider testing, full mobile/browser accessibility coverage or operational rehearsal. Preserve honest release labels and feature flags.
7. **Cloud app limits vs provider limits:** source quotas are application safeguards only. Check current free plan/account allowance before any deployment or invitations; free-tier allowances can change.
8. **Migration/backup:** only the initial local D1 schema exists. Treat it as unpublished source, but write future schema changes as additive migrations and validate backups/restores before real data.
9. **Conventional Silex policy:** upstream documentation requires manual user testing before upstream PR submissions. Preserve AGPL attribution and do not submit changes upstream without the issue/discussion approval link.
10. **Network status at handoff:** a local `git ls-remote` attempt could not resolve `github.com`; the GitHub connector did report no matching `codex/antigravity-handoff` branch. Push must still be confirmed by Git/GitHub before claiming it succeeded.

## 11. Recommended continuation sequence

1. Keep the current local checkout intact. Inspect `git status --short --branch` and save/review its full diff. The handoff commit is docs-only; do not mistake it for a transfer of platform code.
2. Establish which uncommitted files are intentional and preserve them in an explicit, reviewable source commit/patch branch. Do not stage them as part of this handoff task.
3. Reconcile documentation and version/release boundaries; clearly separate static Pages and Worker+D1 editions and keep `/api/config` capability flags honest.
4. Rerun typecheck, secret scan, lint, unit tests, platform integration tests, static build, Worker dry-run and bundle checks. Fix issues before calling the source ready.
5. Perform the repository's required human browser checks on the final source revision and keep automated/local observations labeled as such. Verify phone/tablet, keyboard/screen reader basics, data conflict/recovery, malicious imports, static export and CMS changes.
6. Have the owner perform Cloudflare, Google OAuth and Brevo setup in their own accounts. Test a staged Worker/D1 instance, cross-account isolation, real email/OAuth, migration/restore, quotas and security controls before inviting users.
7. Only then produce a clearly labeled preview release. Do not deploy or connect publishing accounts as part of this handoff.
8. After the foundational platform is stable, prioritize the explicitly deferred Drive connector, collaboration, and publishing with narrow permissions and provider-owned storage/quota controls. Organizations and community templates remain later roadmap items.

The local `AGENTS.md`, `CONTRIBUTING.md`, and original project brief take precedence over guesses in this handoff. If source and this document disagree, inspect the code and latest user instruction, then update the handoff with verified facts.
