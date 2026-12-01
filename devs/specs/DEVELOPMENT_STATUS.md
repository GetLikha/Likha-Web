# Development Status

Living checkpoint for whoever continues Likha Web development (human or AI agent). Read this together with [`devs/AGENT.md`](../AGENT.md) and [`ROADMAP.md`](ROADMAP.md) before starting work. Update it before ending every substantial session.

**Last updated:** 2026-12-01 (Milestone 4 — Penpot-Style Organizations, GitHub OAuth & Direct Publishing)
**Current milestone:** Milestone 4 complete in code & tested locally → Ready for Milestone 5 (Cloudflare Free-Tier Guardrails)
**Active branch:** `antigravity/m4-publishing-and-orgs`

## Verification Baseline (Milestone 4)

| Check | Result |
| :--- | :--- |
| `npm run security:secrets` | Pass (0 secret signatures) |
| `npm run typecheck` (`tsconfig.vibe.json` + `tsconfig.platform.json`) | Pass (0 errors; `editor/vibe/` clean under `--strict`) |
| `npm run lint` (i18n sync + strict ESLint on `editor/vibe/**` & `server/vibe/**`) | Pass (0 errors, 0 warnings) |
| `npm test -- --runInBand` (Jest) | Pass — **52 suites / 251 tests** (including `publish-client.test.ts` and `collab-client.test.ts`) |
| `npm run test:platform` (`workerd` + D1 + `CollabRoom` Durable Object) | Pass — **28 / 28 tests** (Penpot-style org workspace isolation & granular permissions, GitHub OAuth beta invite gate & AES-GCM sealed tokens, GitHub Org atomic publish, Cloudflare Pages Direct Upload, path-traversal/JS rejection) |
| `npm run build` (Webpack production bundle → `dist/vibe/`) | Pass (2 expected GrapesJS chunk-size warnings) |
| `npm run build:platform` (Wrangler dry-run with `COLLAB_ROOM` Durable Object) | Pass (147.49 KiB / 36.40 KiB gzipped) |
| `npm run benchmark:bundles` | Pass → `devs/benchmarks/vibe-bundle.json` |

## Completed in Milestone 4

- **Penpot/Canva-style Organizations (`server/vibe/organizations.ts`, `0003_orgs_and_publishing.sql`, `dashboard.ts`):**
  - Isolated **Personal** vs. **Organization** workspaces via dashboard workspace switcher (`#org-switcher`), with org-scoped project lists (`GET /api/projects?orgId=...`) and creation (`PUT /api/projects/:id`).
  - Roles (`owner`, `admin`, `editor`, `viewer`) plus granular per-member permission toggles (`can_publish`, `can_invite`, `can_delete_sites`) enforced server-side in `resolveProjectAccess` and `projectDelete`.
  - Expiring, revocable, email-bound organization invitations (`/dashboard?org_invite=<code>`) with daily cron cleanup.
- **GitHub OAuth (`server/vibe/github-auth.ts`, `signin.ejs`, `dashboard.ts`):**
  - Sign-in with GitHub (`read:user user:email`, gated by `/asensado/admin` beta invitation codes when `REGISTRATION_MODE=invite`) and incremental `public_repo read:org` publishing scope grant.
  - AES-GCM encrypted `provider_connections` in D1 (`SEAL_KEY`); provider tokens never leave the Worker.
- **Direct Publishing (`server/vibe/publishing.ts`, `editor/vibe/publish-client.ts`, `editor/vibe/editor/publish-dialog.ts`):**
  - **GitHub / GitHub Pages:** Personal and GitHub Organization target picker, repository creation, and atomic single-commit deploys via the GitHub Git Data API.
  - **Cloudflare Pages Direct Upload:** Asset hash manifest + base64 payload upload + deployment creation via Cloudflare API v4 using user-supplied scoped tokens.
  - Server-side `validatePublishFiles` (blocks path traversal, `..`, unsafe extensions, oversized bundles) and D1 deployment history (`project_deployments`).
  - Strictly **$0 / Free-Tier** architecture (Cloudflare Workers/D1/DO/Pages Free, GitHub OAuth & Pages Free, Brevo Free).

## Completed in Milestone 2.5

- **Repository root cleanup & `devs/` reorganization:** Moved all internal docs, `benchmarks/`, `screenshots/`, and `upstream/` from `docs/` into `devs/`; promoted `platform.env.example` to root; superseded root `ANTIGRAVITY.md` with [`devs/AGENT.md`](../AGENT.md); updated `scripts/measure-bundles.mjs`, `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, and all internal cross-links.
- **Security hardening:** Created [`editor/vibe/shared/security.ts`](../../editor/vibe/shared/security.ts) as the single source of truth for CSS/URL/embed validation; enforced server-side `vibeCssPlugins` validation in [`server/vibe/projects.ts`](../../server/vibe/projects.ts); guarded `origin(env)` inside `server/vibe/index.ts`'s `catch` block so misconfigured `APP_ORIGIN` returns clean JSON 503 instead of crashing.
- **Modular architecture:** Extracted [`server/vibe/account.ts`](../../server/vibe/account.ts) and [`server/vibe/admin.ts`](../../server/vibe/admin.ts) from `server/vibe/index.ts`; decomposed the 1,496-line `editor/vibe/index.ts` into [`editor/vibe/shared/dom.ts`](../../editor/vibe/shared/dom.ts) and `editor/vibe/editor/{dialog-helpers,editor-config,dialogs,panels,palette-commands}.ts`.
- **Strict typing, linting & performance:** Eliminated `any` and unused imports in `editor/vibe/` and `server/vibe/`; enabled strict ESLint rules (`no-unused-vars`, `no-explicit-any`, `ban-ts-comment`) on vibe code; fixed O(N) project re-serialization in [`editor/vibe/site-export.ts`](../../editor/vibe/site-export.ts); coalesced selection DOM refreshes via `requestAnimationFrame`.
- **Documentation suite:** Added module headers and TSDoc across `editor/vibe/` and `server/vibe/`; reconciled `README.md` and `devs/` guides; authored [`devs/MAINTENANCE.md`](../MAINTENANCE.md) and [`devs/AGENT.md`](../AGENT.md).

## Feature Status Summary

| Area | Status | Notes |
| :--- | :--- | :--- |
| Visual editor (Simple / Guided / Advanced modes, blocks, layers, pages, states, breakpoints, context menu, shortcuts, onboarding tour) | Done (M1–M2.5) | Modularized under `editor/vibe/editor/` and `editor/vibe/ui/` |
| Global design tokens, Custom CSS, Custom CSS Plugins, safe Custom HTML & HTTPS embeds, pure-CSS + runtime interactions | Done (M2–M2.5) | Unified client + Worker validation via `shared/security.ts` |
| Local CMS, shared header/footer, reusable components (unlink/rename), safe asset library, Silex V3 import, static ZIP export | Done (M1–M2.5) | Single-pass shared CSS export |
| Cloud Workspace Edition (`server/vibe/` Worker + D1 auth, sessions, invites, admin, chunked versioned projects) | Done in code, not deployed | 24 integration tests pass; awaiting operator Cloudflare/Google/Brevo provisioning |
| Multi-user collaboration (roles, invitations, Durable Object live sync & presence, bounded chat) | Done in code, tested locally (M3) | `CollabRoom` Durable Object (hibernatable WebSockets), D1 `0002_collaboration.sql`, `collab-client.ts`, Share/Chat dialogs; awaiting Cloudflare staging deploy |
| Direct publishing (GitHub & Cloudflare Pages) & Penpot-style Organizations | Done in code, tested locally (M4) | `0003_orgs_and_publishing.sql`, `organizations.ts`, `github-auth.ts`, `publishing.ts`, `publish-dialog.ts`, Dashboard Org Switcher; awaiting Cloudflare staging deploy |
| Cloudflare free-tier usage guardrails (70 / 75 / 80% ceiling) | Not started | Planned (M5) |

## Next Recommended Tasks

1. Begin **Milestone 5** (Issue `#5`): Cloudflare free-tier usage telemetry and 70% / 75% / 80% automatic circuit-breaker guardrails.
2. Operator provisioning of staging Cloudflare Worker + D1 + Google OAuth + GitHub OAuth App + Brevo (`devs/guides/PLATFORM-SETUP.md`).
3. Owner manual browser verification of M3 + M4 changes and merge approval to `main`.
