# AI Agent Handover & Engineering Rules (`devs/AGENT.md`)

> **Read this file and [`devs/specs/DEVELOPMENT_STATUS.md`](specs/DEVELOPMENT_STATUS.md) at the start of every AI session.**
> Permanent repository rules remain in [`AGENTS.md`](../AGENTS.md). This document captures the current refactored architecture, the Milestone 2.5 cleanup changelog, and strict coding invariants so future agents never re-introduce clutter or regressions.

---

## 1. Milestone 2.5 Cleanup Changelog (Old Path → New Path)

Do **not** look for or recreate deleted root/`docs/` files. Every relocated or consolidated file is mapped below:

| Old Path | New Path / Action | Notes |
| :--- | :--- | :--- |
| `docs/platform.env.example` | `platform.env.example` (root) | Promoted to root alongside `wrangler.platform.jsonc` |
| `docs/ARCHITECTURE.md` | `devs/ARCHITECTURE.md` | Updated with Mermaid diagrams for refactored codebase |
| `docs/DEVELOPMENT.md` | `devs/guides/DEVELOPMENT.md` | Updated local setup & testing commands |
| `docs/DEPLOYMENT.md` | `devs/guides/DEPLOYMENT.md` | Reconciled with Worker + D1 + Static Pages |
| `docs/PLATFORM-SETUP.md` | `devs/guides/PLATFORM-SETUP.md` | Updated `platform.env.example` references |
| `docs/PLUGINS.md` | `devs/guides/PLUGINS.md` | Aligned with unified `shared/security.ts` |
| `docs/DEVELOPMENT_STATUS.md` | `devs/specs/DEVELOPMENT_STATUS.md` | Updated to M2.5 baseline |
| `docs/PROJECT-BRIEF.md` | `devs/specs/PROJECT-BRIEF.md` | Preserved original requirements contract |
| `docs/ROADMAP.md` | `devs/specs/ROADMAP.md` | Updated M1–M2.5 completion status |
| `docs/DESIGNER-REVIEW.md` | `devs/archive/DESIGNER-REVIEW.md` | Historical 2026-11-29 review record |
| `docs/UPSTREAM-INSPECTION.md` | `devs/archive/UPSTREAM-INSPECTION.md` | Historical 2026-11-29 upstream baseline |
| `docs/VALIDATION.md` | `devs/archive/VALIDATION.md` | Historical 2026-11-29 validation record |
| `docs/benchmarks/` | `devs/benchmarks/` | `scripts/measure-bundles.mjs` updated to write here |
| `docs/screenshots/` | `devs/screenshots/` | `README.md` image links updated |
| `docs/upstream/` | `devs/upstream/` | `CONTRIBUTING.md` upstream link updated |
| `ANTIGRAVITY.md` (root) | Deleted (superseded by `devs/AGENT.md`) | Active handoff rules consolidated here |
| `docs/` | Removed (empty) | Replaced completely by `devs/` |

---

## 2. Current Architecture & File Map

### Browser Application (`editor/vibe/`)
```text
editor/vibe/
├── index.ts                     # Slim /editor bootstrap, autosave, mode switching & canvas fit (~540 lines)
├── dashboard.ts                 # /dashboard site management entrypoint
├── signin.ts                    # /signin passwordless OTP + Google OIDC entrypoint
├── admin.ts                     # /asensado/admin/ operator dashboard entrypoint
├── home.ts, home-motion.ts      # / public landing page entrypoint
├── shared/
│   ├── dom.ts                   # Shared $, element(), downloadBlob() DOM helpers
│   ├── error-codes.ts           # SINGLE SOURCE OF TRUTH: LW-* error codes, REF-* support IDs, secret-scrubbed support reports
│   └── security.ts              # SINGLE SOURCE OF TRUTH: UNSAFE_CSS_RE, safeUrl, safeEmbedUrl, safeEmbedSandbox, escapeHtml, validateCssPluginsPayload
├── editor/
│   ├── dialog-helpers.ts        # Toast notifications, error reporting, accessible <dialog> helpers
│   ├── editor-config.ts         # GrapesJS init, style sectors, blocks, SVG icons, live attribute guard
│   ├── dialogs.ts               # CSS plugins, Custom CSS, Embed, Custom HTML, Breakpoints, Tokens, Remote Asset & CMS entry dialogs
│   ├── panels.ts                # Pages, Components, Tokens, CSS Plugins, Assets, CMS & Navigator search panels
│   └── palette-commands.ts      # Ctrl/Cmd+K command palette registration & canvas shortcut forwarding
├── ui/                          # Focused UI chrome (command-palette, context-menu, icons, inspector, motion, onboarding-tour, simple-mode, state-preview, theme)
└── [domain modules]             # asset-manager, breakpoints, cms, cms-data, components-manager, css-plugins, custom-css,
                                 # custom-html, dashboard-data, design-tokens, interactions, page-settings, platform-client,
                                 # project-format, project-store, shared-layout, silex-v3-import, site-blocks, site-export, templates
```

### Cloudflare Worker & D1 Backend (`server/vibe/`)
```text
server/vibe/
├── index.ts                     # Worker fetch() router, HTTPS redirect, Origin/CSRF check, safe error handler, daily cron
├── account.ts                   # /api/session, /api/auth/logout, /api/auth/logout-others, /api/account
├── admin.ts                     # /api/admin/overview, /api/admin/invites, /api/admin/users/:id (role=admin + requireFresh)
├── auth.ts                      # /api/auth/email/* (Brevo OTP) & /api/auth/google/* (OIDC PKCE + JWKS)
├── projects.ts                  # /api/projects/* CRUD, owner-scoped D1 batching, 32k UTF-16-safe chunks, server-side HTML/CSS/plugin validation
├── session.ts                   # D1 session lookup, rate limiting, Origin/CSRF, requireFresh, atomic registration
├── crypto.ts                    # SHA-256, HMAC, AES-GCM seal/unseal, constant-time compare, __Host- cookies, origin()
├── types.ts                     # Env bindings, HttpError, hardened JSON responses, streaming body parser
└── migrations/
    └── 0001_platform.sql        # D1 schema (users, identities, sessions, beta_invites, email_challenges, oauth_states, rate_limits, projects, project_versions, project_chunks)
```

---

## 3. Strict AI Coding Rules

1. **Documentation Placement:** Never create internal engineering docs, status files, benchmarks, or screenshots at the repository root or in `docs/`. All internal docs belong in `devs/` (`devs/guides/`, `devs/specs/`, `devs/archive/`, `devs/benchmarks/`, `devs/screenshots/`). Only `README.md`, `AGENTS.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`, `THANKS.md`, and `platform.env.example` belong at the root.
2. **Single Source of Truth for Security:** Never duplicate `UNSAFE_CSS_RE`, `safeUrl`, `safeEmbedUrl`, `safeEmbedSandbox`, or `escapeHtml`. Always import from `editor/vibe/shared/security.ts` (which is intentionally DOM-free so both `editor/vibe/` and `server/vibe/` share it).
3. **Strict Typing & Linting:** `eslint.config.mjs` enforces `@typescript-eslint/no-unused-vars`, `no-explicit-any`, and `ban-ts-comment` as **errors** on `editor/vibe/**/*.ts` and `server/vibe/**/*.ts`. Never weaken these rules or add `any` / `@ts-ignore`.
4. **D1 & Worker Invariants:**
   - Every D1 SQL statement MUST use `.bind(...)` parameterized placeholders (zero string interpolation of user values).
   - Every project query MUST scope by `owner_id = auth.user.id`.
   - Every state-changing API route MUST pass `requireOrigin` + `csrf` (and `requireFresh` for account deletion, logout-others, and admin mutations).
   - Never call `origin(env)` unguarded inside a `catch` block (use `isHttpsOrigin(env)`).
   - Never add `allow-scripts` to the editor canvas iframe (`sandbox="allow-same-origin"` only).
5. **High-Signal Comments Only:** Every new module must include a concise top-of-file `@fileoverview` header explaining what it owns. Document exported functions/types with TSDoc and explain non-obvious "why" invariants inline. Never write noise comments that restate syntax.
6. **Avoid Anti-Patterns:** Keep `editor/vibe/index.ts` slim — place new dialogs in `editor/vibe/editor/dialogs.ts`, new panels in `editor/vibe/editor/panels.ts`, and new Worker routes in focused `server/vibe/` modules. Do not re-serialize `editor.getProjectData()` inside page loops.
7. **Verification Before Reporting Done:** Always run:
   ```sh
   npm run security:secrets && npm run typecheck && npm run lint && npm test -- --runInBand && npm run test:platform && npm run build
   ```
   and `XDG_CONFIG_HOME=/tmp/wrangler-cfg WRANGLER_LOG_PATH=/tmp/wrangler-logs npm run build:platform`.

---

## 4. Permanent GitHub Workflow, Branding & Maintainability Rules

These rules apply to **every** future feature, bug fix, and milestone (not just a single release):

1. **GitHub Issue Step-by-Step Tracking — One Issue Per Component (Mandatory):**
   - Create a **separate, dedicated GitHub Issue for every distinct component, bug group, or vulnerability category** (never bundle unrelated components, bugs, vulnerabilities, and error-handling passes into a single catch-all issue).
   - Append **at least 5 sequential step comments** to each component issue as work progresses (investigation, root-cause analysis, architectural decisions, implementation checkpoints, bugs discovered & fixed, test/build outputs, and commit SHAs) so human developers can read the full engineering trail without reverse-engineering diffs.
2. **Default Branch Maintenance:**
   - After pushing a new milestone branch, attempt to update the GitHub default branch (`gh repo edit GetLikha/Likha-Web --default-branch <branch>`). If the active token lacks repo-admin scope, inform the owner immediately with the exact branch name.
3. **Official Likha Studios Branding (`GetLikha/GetLikha`):**
   - Follow `DESIGN_RULEBOOK.md` and `BRAND_PRESS_RULES.md`: Likha triad (`#0038A8` Royal Blue, `#FBD116` Sun Gold, `#CE1126` Crimson), Obsidian (`#050608` / `#0d1016` / `#12161f`) & Light Gallery (`#f5f5f7` / `#ffffff`) surfaces, and grounded craftsperson copy.
   - **Never reference third-party competitors** (such as Canva, Webflow, or unrelated design tools) in UI strings, command palette keywords, onboarding copy, or code comments. Keep legally required AGPL-3.0-only upstream attribution to **Silex** and **GrapesJS**.
4. **Human-Maintainable Code Architecture (Prevent Future Refactors):**
   - Keep modules small and focused (`< 300` lines where practical) with clean separation between UI, pure logic/translation, and network/storage I/O.
   - Every file must open with `@fileoverview`, every exported API must have TSDoc, and non-obvious logic must carry concise inline "why" comments.
   - Keep optional plugins/connectors cleanly isolated from core platform milestones so new features never destabilize shipped milestones.
