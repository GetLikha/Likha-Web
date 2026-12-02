# AI Agent Handover & Engineering Invariants (`devs/AGENT.md`)

> **Read this file, [`AGENTS.md`](../AGENTS.md), [`devs/specs/DEVELOPMENT_STATUS.md`](specs/DEVELOPMENT_STATUS.md), and [`devs/specs/ROADMAP.md`](specs/ROADMAP.md) at the start of every session.**

---

## 1. Current Repository Map

### Core Browser Application (`editor/vibe/`)

```text
editor/vibe/
├── index.ts                     # /editor bootstrap, autosave, mode switching & canvas fit (~1,140 lines; target for Phase 1 slimming)
├── dashboard.ts                 # /dashboard site management entrypoint
├── home.ts, home-motion.ts      # / product landing page
├── shared/
│   ├── dom.ts                   # Shared $, element(), downloadBlob() DOM helpers
│   ├── error-codes.ts           # SINGLE SOURCE OF TRUTH: LW-* error codes, REF-* support IDs, secret-scrubbed support reports
│   └── security.ts              # SINGLE SOURCE OF TRUTH: UNSAFE_CSS_RE, safeUrl, safeEmbedUrl, safeEmbedSandbox, escapeHtml
├── editor/
│   ├── dialog-helpers.ts        # Toast notifications, error reporting, accessible <dialog> helpers
│   ├── editor-config.ts         # GrapesJS init, style sectors, blocks, SVG icons, live attribute guard
│   ├── dialogs.ts               # Custom CSS, CSS plugins, Embeds, Custom HTML, Breakpoints, Tokens, Remote Asset & CMS dialogs
│   ├── panels.ts                # Pages, Components, Tokens, CSS Plugins, Assets, CMS & Navigator search panels
│   └── palette-commands.ts      # Ctrl/Cmd+K command palette registration & canvas shortcut forwarding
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
- `devs/testing/` — Structured testing checklists (`CORE-FUNCTIONALITY-CHECKLIST.md`).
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
   - Every state-changing API route must pass `requireOrigin` + `csrf`.
   - Never call `origin(env)` unguarded inside a `catch` block (use `isHttpsOrigin(env)`).
6. **Modular architecture:** Keep modules small and focused (`< 300` lines where practical), with `@fileoverview` headers and TSDoc on exported APIs. Do not add new dialogs/panels/feature wiring into `editor/vibe/index.ts`.
7. **Branding & attribution:**
   - Follow Likha Studios branding (`#0038A8` Royal Blue, `#FBD116` Sun Gold, `#CE1126` Crimson, Obsidian & Light Gallery surfaces).
   - Never reference third-party proprietary competitors in UI strings, command palette keywords, or code comments.
   - Always preserve upstream `AGPL-3.0-only` attribution to **Silex** and **GrapesJS**.
8. **Git safety:** Never change the GitHub default branch, never force-push, and never merge into `main` without explicit owner approval.
9. **Verification gate before reporting work done:**
   ```sh
   npm run security:secrets && npm run typecheck && npm run lint && npm test -- --runInBand && npm run test:platform && npm run build
   ```
   Automated checks prove **Automated-test verified** only — never claim **Manually verified**, **Browser verified**, or **Production verified** without actual evidence.
