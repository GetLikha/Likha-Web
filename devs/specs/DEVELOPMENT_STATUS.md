# Development Status

Living checkpoint for whoever continues Likha Web development (human or AI agent). Read this together with [`devs/AGENT.md`](../AGENT.md) and [`ROADMAP.md`](ROADMAP.md) before starting work. Update it before ending every substantial session.

**Last updated:** 2026-12-01 (Milestone 4.4 — Client-Side Site Search, Zero-Backend Storefront & `/plugins` Marketplace)
**Current milestone:** Milestone 4.4 complete & verified → Ready for Milestone 5 (Cloudflare Free-Tier Guardrails)
**Active branch:** `antigravity/m4-4-search-and-store`

## Verification Baseline (Milestone 4.4)

| Check | Result |
| :--- | :--- |
| `npm run security:secrets` | Pass (0 secret signatures) |
| `npm run typecheck` (`tsconfig.vibe.json` + `tsconfig.platform.json`) | Pass (0 errors; `editor/vibe/` clean under `--strict`) |
| `npm run lint` (i18n sync + strict ESLint on `editor/vibe/**` & `server/vibe/**`) | Pass (0 errors, 0 warnings) |
| `npm test` (Jest) | Pass — **62 suites / 286 tests** (including `search-index.test.ts`, `store-data.test.ts`, `plugin-registry.test.ts`, and `site-export.test.ts`) |
| `npm run test:platform` (`workerd` + D1 + `CollabRoom` Durable Object) | Pass — **28 / 28 tests** |
| `npm run build` (Webpack production bundle → `dist/vibe/`) | Pass |
| `npm run build:platform` (Wrangler dry-run with `COLLAB_ROOM` Durable Object) | Pass (167.73 KiB / 41.33 KiB gzipped) |
| Standalone plugin repos (`likha-plugin-search`, `likha-plugin-store`) | Pass — 2/2 tests each, published `v0.1.0` + GitHub Releases |

## Completed in Milestone 4.4

- **Client-Side Site Search (`GetLikha/likha-plugin-search` @ `v0.1.0` — Issue `#27`):** Shared DOM-free indexer (`editor/vibe/shared/search-index.ts`) indexing pages, `#section` anchors, `#hashtags`, CMS articles, Storefront products, and `mailto:`/`tel:` contact info into a compact `assets/search-index.json` (<= 256 KiB) + zero-dependency DOM-XSS-safe `assets/likha-search.js` runtime with `#hashtag` filtering and anchor jump highlight.
- **Zero-Backend Storefront & Payment Links (`GetLikha/likha-plugin-store` @ `v0.1.0` — Issue `#28`):** Shared DOM-free catalog schema (`editor/vibe/shared/store-data.ts`) with automatic region-aware default currency detection (cleanly defaulting to `USD` on error), Cafe/Menu & Retail presets, strict HTTPS validation for **Stripe Payment Links**, **PayMongo Links**, **PayPal** (links + `cmd=_cart&upload=1` multi-item cart upload), **Shopify Cart Permalink**, and zero-fee **WhatsApp / Email Order Requests**, plus optional `localStorage` cart drawer (`assets/likha-store.js`).
- **Exporter, Worker Validation & Direct Publish (Issue `#29`):** Wired `vibeStore` & `vibeSearch` validation into `project-format.ts` and `server/vibe/projects.ts`, conditional `_headers` CSP (`connect-src 'self'` only when Search is active) in `site-export.ts`, and static safety validation for `search-index.json`, `likha-search.js`, and `likha-store.js` in `server/vibe/publishing.ts`.
- **`/plugins` Marketplace & GitHub Release Sync (Issue `#30`):** Opt-in plugin lifecycle (none installed or enabled by default), live GitHub Releases/Tags version checks (`editor/vibe/plugin-registry.ts`) with one-click **Update**, plugin search bar + category filters (community registry ready), and clean per-card **Settings** modals with setup tools & GitHub version history (replacing the bottom workbench).
- **In-Editor Store Manager, Site Blocks & `#Hashtag` Inspector (Issue `#31`):** Added `LocalStore` (`editor/vibe/store.ts`), the in-editor **Store** panel (`editor/vibe/editor/store-panel.ts`), 4 curated blocks (`site-search-bar`, `product-grid`, `payment-link-button`, `cart-drawer-button`), and the `#Hashtags` / jump target / exclude inspector controls in `#settings-pane`.

## Completed in Milestone 4.3

- **One-Issue-Per-Component Rule (Issue `#23`):** Codified permanent one-issue-per-component workflow and architecture map entry in `devs/AGENT.md`.
- **Shared `LW-*` Error Registry (Issue `#24`):** Added DOM-free `editor/vibe/shared/error-codes.ts` (33 canonical codes across 8 domains, `REF-XXXXXX` support IDs, `inferErrorCode()`, secret-scrubbed `formatSupportReport()`) + `error-codes.test.ts`.
- **Worker Integration (Issue `#25`):** Extended `HttpError` (`server/vibe/types.ts`), structured JSON logs & `{ error, code, errorCode, refId }` responses (`server/vibe/index.ts`, `session.ts`), and Miniflare assertions (`scripts/test-platform.mjs`).
- **Browser UI & One-Click Copy Details (Issue `#26`):** Built reusable `editor/vibe/ui/error-banner.ts` (+ `error-banner.test.ts`), `LikhaError` parsing in `platform-client.ts`, and wired `[LW-* · REF-*]` badges + **Copy details** buttons across `editor`, `dashboard`, `plugins`, `signin`, and `admin`.

## Completed in Milestone 4.2

- **Security Hardening (15 vulnerabilities patched, V1–V15 — Issue `#22`):** Hardened `crypto.ts` (`unseal` IV/tag checks, chunked `base64url`, `readCookie` bounds), `shared/security.ts` (`data:image/svg+xml` CSS block, `hasControlChars`/`stripControlChars`, `isPrivateHost`), `public/vibe-headers` (COOP/CORP/X-Permitted-Cross-Domain-Policies), `collab-room.ts` (`x-collab-internal` guard, 40-socket room cap, presence scrub), `collaboration.ts` & `organizations.ts` (atomic single-use invite redemption preventing TOCTOU races), `github-auth.ts` (callback rate limit, empty-cookie short-circuit, Cloudflare `success: true` check), and `publishing.ts` (static JS safety check on `assets/likha-motion.js`, prototype-key/base64 validation, strict Git ref regex, private `customDomain` block).
- **Bugs Squashed (10 bugs, B1–B10) & Error-Handling Hardened (15 paths, E1–E15):** Fixed org-scoped site creation quota, root `owner.github.io` Pages URL, UTF-8 byte counting, Durable Object zombie socket close, duplicate `:root` token rules on Silex/GrapesJS exports, corrupt `.penpot` ZIP handling, floating AI card unmount race, and wrapped all upstream GitHub/Cloudflare/AI/cron/WebSocket I/O in explicit timeout and JSON error handlers.

## Completed in Milestone 4.1

- **Mode Transitions & Likha Studios Branding (Issue `#19`):** Smooth FLIP canvas recentering + GPU-composited `.topbar::before` Crimson (`#CE1126`) / Sun Gold (`#FBD116`) / Obsidian (`#0d1016`) transitions across `Simple` ↔ `Guided` ↔ `Advanced`, dark-mode contrast fix, zero third-party competitor brand mentions, and permanent GitHub issue/default-branch/maintainability rules codified in `devs/AGENT.md`.
- **Dedicated Dashboard Plugins Page & 4 Standalone `v0.1.0` Connectors (Issue `#20`):** Built `/plugins` (`plugins.ejs`, `plugins.ts`, `plugins.scss`) + isolated `plugin-host.ts` registry, bidirectional **Silex V3** & **GrapesJS** connectors, **Penpot** `.penpot`/JSON importer, **AI Website Assistant** prioritizing Chrome's built-in **$0 Gemini Nano** + ChatGPT/Claude/Gemini/Ollama BYOK adapters, 4 dedicated test suites, and 8 real bugs identified & fixed during audit.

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
