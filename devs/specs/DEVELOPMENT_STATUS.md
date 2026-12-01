# Development Status

Living checkpoint for whoever continues Likha Web development (human or AI agent). Read this together with [`devs/AGENT.md`](../AGENT.md) and [`ROADMAP.md`](ROADMAP.md) before starting work. Update it before ending every substantial session.

**Last updated:** 2026-12-01 (Milestone 2.5 — Production-Readiness Refactor & Repository Cleanup)
**Current milestone:** Milestone 2.5 complete → Ready for Milestone 3 (Multi-User Collaboration)
**Active branch:** `antigravity/m2-5-codebase-refactoring`

## Verification Baseline (Milestone 2.5)

| Check | Result |
| :--- | :--- |
| `npm run security:secrets` | Pass (0 secret signatures) |
| `npm run typecheck` (`tsconfig.vibe.json` + `tsconfig.platform.json`) | Pass (0 errors; `editor/vibe/` clean under `--strict`) |
| `npm run lint` (i18n sync + strict ESLint on `editor/vibe/**` & `server/vibe/**`) | Pass (0 errors, 0 warnings) |
| `npm test -- --runInBand` (Jest) | Pass — **50 suites / 249 tests** |
| `npm run test:platform` (`workerd` + D1, mocked Google/Brevo) | Pass — **24 / 24 tests** (including new `vibeCssPlugins` server validation) |
| `npm run build` (Webpack production bundle → `dist/vibe/`) | Pass (2 expected GrapesJS chunk-size warnings) |
| `npm run build:platform` (Wrangler dry-run) | Pass (use `XDG_CONFIG_HOME=/tmp/wrangler-cfg WRANGLER_LOG_PATH=/tmp/wrangler-logs` in sandboxed environments) |
| `npm run benchmark:bundles` | Pass → `devs/benchmarks/vibe-bundle.json` |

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
| Multi-user collaboration (roles, invitations, Durable Object live sync & presence) | Not started | Next milestone (M3) |
| Direct publishing (GitHub & Cloudflare Pages) | Not started | Planned (M4) |
| Cloudflare free-tier usage guardrails (70 / 75 / 80% ceiling) | Not started | Planned (M5) |

## Next Recommended Tasks

1. Owner manual browser verification of M2.4 + M2.5 changes and merge approval to `main`.
2. Begin **Milestone 3**: Multi-user workspaces, roles (`owner` / `editor` / `viewer`), email invitations, and Durable Objects live sync/presence.
3. Operator provisioning of staging Cloudflare Worker + D1 + Google OAuth + Brevo (`devs/guides/PLATFORM-SETUP.md`).
