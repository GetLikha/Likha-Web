# AI Agent Handover & Engineering Invariants (`devs/AGENT.md`)

> **Read this file, [`AGENTS.md`](../AGENTS.md), [`devs/specs/DEVELOPMENT_STATUS.md`](specs/DEVELOPMENT_STATUS.md), and [`devs/specs/ROADMAP.md`](specs/ROADMAP.md) at the start of every session.**

---

## 1. Current Repository Map

### Core Browser Application (`editor/vibe/`)

```text
editor/vibe/
├── index.ts                     # /editor bootstrap, autosave, mode switching & canvas fit (~917 lines; Phase 1 slimming in progress)
├── dashboard.ts                 # /dashboard site management entrypoint
├── home.ts, home-motion.ts      # / product landing page
├── shared/
│   ├── dom.ts                   # Shared $, element(), downloadBlob() DOM helpers
│   ├── error-codes.ts           # SINGLE SOURCE OF TRUTH: LW-* error codes, REF-* support IDs, secret-scrubbed support reports
│   ├── feature-flags.ts         # SINGLE SOURCE OF TRUTH: DOM-free feature flags isolating frozen Phase 8/9 platform features
│   └── security.ts              # SINGLE SOURCE OF TRUTH: UNSAFE_CSS_RE, safeUrl, safeEmbedUrl, safeEmbedSandbox, escapeHtml
├── editor/
│   ├── dialog-helpers.ts        # Toast notifications, error reporting, accessible <dialog> helpers
│   ├── editor-config.ts         # GrapesJS init, style sectors, blocks, SVG icons, live attribute guard
│   ├── dialogs.ts               # Custom CSS, CSS plugins, Embeds, Custom HTML, Breakpoints, Tokens, Remote Asset & CMS dialogs
│   ├── frozen-integrations.ts   # Lazy-loaded wiring for frozen Phase 8/9 integrations (loaded only when flags enabled)
│   ├── panels.ts                # Pages, Components, Tokens, CSS Plugins, Assets, CMS & Navigator search panels
│   ├── palette-commands.ts      # Ctrl/Cmd+K command palette registration & canvas shortcut forwarding
│   ├── preview-controller.ts    # Live preview iframe & device viewport controller (extracted from index.ts)
│   └── project-dialogs.ts       # Project create, open, rename & recovery dialogs (extracted from index.ts)
├── ui/                          # Focused UI chrome (command-palette, context-menu, error-banner, icons, inspector, motion, onboarding-tour, simple-mode, state-preview, theme)
└── [core domain modules]        # asset-manager, breakpoints, cms, cms-data, components-manager, css-plugins, custom-css,
                                 # custom-html, dashboard-data, design-tokens, interactions, page-settings, project-format,
                                 # project-store, shared-layout, silex-v3-import, site-blocks, site-export, templates
```

### Frozen / Postponed Platform & Experimental Modules (Preserve, Do Not Expand Until Phase 8–9)

```text
editor/vibe/
├── plugins.ts, plugin-host.ts, plugin-registry.ts, editor/plugins-panel.ts   # /plugins marketplace (Phase 8/9)
├── connectors/{ai,grapesjs,penpot,silex}-connector.ts, editor/ai-assistant.ts # Experimental connectors & AI (Phase 8/9)
├── store.ts, store-runtime.ts, shared/store-data.ts, editor/store-panel.ts   # Storefront plugin (Phase 9)
├── search.ts, search-runtime.ts, shared/search-index.ts                      # Search plugin (Phase 9)
├── collab-client.ts, editor/collab-dialogs.ts                                # Collaboration UI (Phase 9)
├── publish-client.ts, editor/publish-dialog.ts                               # Cloud direct publish UI (Phase 9)
└── platform-client.ts, signin.ts, admin.ts                                   # Cloud workspace auth/admin UI (Phase 9)

server/vibe/                                                                  # Cloudflare Worker + D1 + Durable Object (Phase 9)
├── index.ts, auth.ts, account.ts, admin.ts, projects.ts, session.ts, crypto.ts, types.ts
├── collaboration.ts, collab-room.ts, organizations.ts, github-auth.ts, publishing.ts
└── migrations/{0001_platform.sql, 0002_collaboration.sql, 0003_orgs_and_publishing.sql}
```

### Internal Documentation (`devs/`)

- `devs/audits/` — Repository, architecture, documentation, and offline-access audit records.
- `devs/architecture/` — Technical Decision Records (`PROJECT-FORMAT-TDR.md`, `EXTENSION-ECOSYSTEM-RESEARCH.md`).
- `devs/testing/` — Structured testing checklists (`CORE-FUNCTIONALITY-CHECKLIST.md`) and Playwright E2E guide (`PLAYWRIGHT.md`; suite in `e2e/core-editor.spec.ts`).
- `devs/specs/` — Single-source-of-truth status (`DEVELOPMENT_STATUS.md`), roadmap (`ROADMAP.md`), and historical brief (`PROJECT-BRIEF.md`).
- `devs/guides/` — Developer, deployment, platform-setup, and plugin guides.
- `devs/archive/` & `devs/upstream/` — Historical records and upstream Silex documentation.

---

## 2. Strict Coding Invariants

1. **Documentation placement:** Never create internal engineering docs, audits, benchmarks, or screenshots at the repository root or in `docs/`. All internal docs belong under `devs/`.
2. **Single source of truth for security:** Never duplicate `UNSAFE_CSS_RE`, `safeUrl`, `safeEmbedUrl`, `safeEmbedSandbox`, or `escapeHtml`. Always import from `editor/vibe/shared/security.ts` (kept DOM-free so client and Worker share it).
3. **Strict typing & linting:** `eslint.config.mjs` enforces `no-unused-vars`, `no-explicit-any`, and `ban-ts-comment` as errors on `editor/vibe/**/*.ts` and `server/vibe/**/*.ts`. Never weaken these rules.
4. **Canvas & preview isolation:** Never add `allow-scripts` to the same-origin editor canvas iframe (`sandbox="allow-same-origin"` only). Previews must remain in an opaque sandbox (`sandbox="allow-scripts"` without `allow-same-origin`).
5. **D1 & Worker invariants (for any touch to `server/vibe/`):**
   - Parameterized `.bind(...)` queries only (zero SQL string interpolation).
   - Every project query must enforce server-side ownership/membership checks.
   - **Per-protocol request security controls (no blanket exemptions):**
     - *Browser-originated state-changing requests:* Must retain `requireOrigin` validation and `csrf` token protection (`server/vibe/session.ts`).
     - *OAuth callbacks* (`/api/auth/google/callback`, `/api/auth/github/callback`): Cross-site GET redirects cannot carry browser CSRF headers; must enforce cryptographic `state` bound to an HTTP-only `oauth` cookie in D1 (`oauth_states`), expiration checks, PKCE `code_verifier` + `nonce` (where OIDC supports them), and rate limiting.
     - *Webhooks (if introduced):* Must enforce provider cryptographic signature verification, timestamp/nonce replay protection, and bounded payload validation.
     - *Scheduled or internal tasks* (e.g., Worker `scheduled()` cron handler): Must not be exposed as unauthenticated public HTTP routes; enforce dedicated runtime bindings or internal secret authentication, parameterized D1 queries, and bounded execution controls.
   - Never call `origin(env)` unguarded inside a `catch` block (use `isHttpsOrigin(env)`).
6. **Modular architecture & layer separation:** Keep modules small and focused (`< 300` lines where practical), with `@fileoverview` headers and TSDoc on exported APIs. Do not add new dialogs/panels/feature wiring into `editor/vibe/index.ts`. Maintain clear separation across four layers: **(1) Upstream** (`grapesjs`, `editor/grapesjs/*`, `grapesjs-plugins/*`), **(2) Vibe reusable engines/adapters**, **(3) Likha product shell**, and **(4) Third-party npm dependencies**.
7. **Upstream read-only zone & adapter boundary:** Treat `editor/grapesjs/*` and `grapesjs-plugins/*` (pinned to Silex commit `b159d24303b64923157ec77eaf68122a29e4ed46`, `AGPL-3.0-only` for Silex sources) as read-only upstream sources. Place Likha-specific behavior in thin adapters under `editor/vibe/editor/` instead of editing upstream files. Never depend on frozen standalone `@silexlabs/*` npm packages; consume monorepo source via adapters and test runtime compatibility against Likha's pinned `grapesjs` (`0.23.9`, `BSD-3-Clause`). Follow the 10-step safe deletion protocol in [`AGENTS.md`](../AGENTS.md) before removing any file or dependency.
8. **Branding & attribution:**
   - Follow Likha Studios branding (`#0038A8` Royal Blue, `#FBD116` Sun Gold, `#CE1126` Crimson, Obsidian & Light Gallery surfaces).
   - Preserve all protected product surfaces (Likha homepage, dashboard, editor UI/UX, Simple/Guided/Advanced modes, Photoshop-style floating AI card UI, and the 6 independent `GetLikha/likha-plugin-*` repos).
   - Never reference third-party proprietary competitors in UI strings, command palette keywords, or code comments.
   - Always preserve original copyright notices, license headers, and attribution requirements: **Silex** (`AGPL-3.0-only`), **GrapesJS** (`BSD-3-Clause`), and each third-party dependency's actual license (never attribute Silex's `AGPL-3.0-only` license to GrapesJS or unrelated dependencies).
9. **Git safety:** Never change the GitHub default branch, never force-push, and never merge into `main` without explicit owner approval.
10. **Verification gate before reporting work done (`pnpm` workspace commands):**
    ```sh
    pnpm security:secrets && pnpm typecheck && pnpm lint && pnpm test --runInBand && pnpm test:platform && pnpm build && pnpm benchmark:bundles && pnpm test:e2e
    ```
    Automated checks (including Jest, Miniflare, and Playwright E2E) prove **Automated-test verified** only — never claim **Manually verified**, **Browser verified** (which requires recorded browser-specific human acceptance checks), or **Production verified** without actual recorded evidence.
