# Repository & Architecture Audit — Core Stabilization Reset

**Audit Date:** 2026-12-02  
**Branch:** `stabilization/core-reset` (branched from `antigravity/m4-4-search-and-store` @ `01f3837c5`)  
**Repository:** `https://github.com/GetLikha/Likha-Web` (upstream: `silexlabs/Silex` @ `b159d24303b64923157ec77eaf68122a29e4ed46`)

---

## 1. Executive Summary

Between 2026-11-29 and 2026-12-02, Likha Web grew rapidly from a local GrapesJS/Silex V3 browser shell (`0.1.0`) to a **21,303-line** TypeScript codebase spanning a browser editor (`editor/vibe/`), a Cloudflare Worker + D1 + Durable Object backend (`server/vibe/`), 6 opt-in plugins/connectors, multi-user collaboration, organizations, direct GitHub/Cloudflare Pages publishing, client-side search, zero-backend storefront, and an AI website assistant.

While automated checks are green at the baseline commit:

| Check | Baseline Result (2026-12-02) |
| :--- | :--- |
| `node scripts/check-secrets.mjs` | Pass (0 secret signatures) |
| `tsc --noEmit -p tsconfig.vibe.json && tsc --noEmit -p tsconfig.platform.json` | Pass (0 errors) |
| `extract-i18n.mjs --check` + `eslint "{editor,server,common}/**/*.ts"` | Pass (0 errors, 0 warnings) |
| Jest (`--runInBand`) | Pass — **63 suites / 290 tests** |
| `node scripts/test-platform.mjs` (Miniflare `workerd` + D1 + `CollabRoom`) | Pass — **28 / 28 tests** |

**Critical finding:** Almost none of the editor's core visual workflows, responsive styling, multi-page export, asset handling, or platform features have been **Manually verified**, **Browser verified** across real browsers/devices, or **Production verified**. Automated Jest (jsdom) and Miniflare tests verify serialization and API contracts, not real WYSIWYG editing, layout rendering, drag-and-drop, touch behavior, or cross-browser reliability.

---

## 2. Repository & Git Hygiene Findings

1. **No `main` branch on `origin`:** `git ls-remote --heads origin` contains 13 `antigravity/*` branches plus the newly created `stabilization/core-reset`, with no `main` branch on `GetLikha/Likha-Web` (`main` exists only on the `silex-vibe` remote).
2. **Stale package metadata (`package.json`):**
   - `name` is still `@asensado/silex-vibe`.
   - `repository`, `homepage`, and `bugs` still point to `https://github.com/Asensado/Silex-Vibe`.
   - `version` is still `0.2.0-alpha.1` despite milestones M2.5–M4.4.
3. **CI trigger gap (`.github/workflows/ci.yml`):** Push triggers only run on `[main, 'codex/**']`, not on `stabilization/**` or `antigravity/**` branches (PRs still trigger CI).
4. **Retained upstream directories:** `desktop/` (Tauri v2 + Vue), `server-rust/` (Rust server), `server/` (legacy Express + GitLab connectors), `editor/` (legacy Silex client), and `grapesjs-plugins/` (14 upstream plugins) remain in the repository. Only `editor/grapesjs/{blocks,body-remap,css-props,semantic}` and `grapesjs` (`0.23.9`) are bundled into `dist/vibe/`.

---

## 3. Codebase & Architecture Metrics

### Largest Active Source Files (`editor/vibe/` & `server/vibe/`)

| File | Lines | Concern / Risk |
| :--- | ---: | :--- |
| `editor/vibe/index.ts` | 1,140 | Regrew past 1,100 lines after M2.5 decomposition (~540 lines → 1,140 lines) due to collab, publishing, store, search, AI, and plugin wiring. |
| `editor/vibe/ui/simple-mode.ts` | 584 | Large UI controller tightly coupled to GrapesJS selection events. |
| `editor/vibe/plugins.ts` | 531 | `/plugins` marketplace UI + live GitHub API fetching. |
| `editor/vibe/editor/dialogs.ts` | 496 | Multi-purpose dialog hub; mixes core dialogs with CSS plugin dialogs. |
| `server/vibe/publishing.ts` | 493 | GitHub Git Data API + Cloudflare Pages direct upload (advanced platform). |
| `editor/vibe/editor/panels.ts` | 490 | All sidebar panels in one file. |
| `editor/vibe/dashboard.ts` | 459 | Dashboard + org switcher + cloud/local project CRUD. |
| `editor/vibe/connectors/penpot-connector.ts` | 454 | Experimental `.penpot` importer. |
| `editor/vibe/home-motion.ts` | 449 | Marketing homepage animations/carousel. |
| `server/vibe/projects.ts` | 415 | Cloud D1 project CRUD + HTMLRewriter validation. |
| `editor/vibe/connectors/ai-connector.ts` | 415 | Experimental Chrome Gemini Nano + BYOK AI connector. |
| `server/vibe/organizations.ts` | 408 | Multi-user org workspaces & granular permissions. |

### Verification Status Categories (Used Across All Docs)

- **Implemented:** Code exists in the repository.
- **Automated-test verified:** Relevant automated unit/DOM/Miniflare tests pass.
- **Manually verified:** A human has tested the workflow end-to-end.
- **Browser verified:** Verified in an actual browser (desktop and/or mobile) against a running build.
- **Production verified:** Verified in a real deployed environment.

---

## 4. Feature Inventory (Implemented, Incomplete, Experimental, Freeze Candidates)

### A. Core Editor Scope (Retain & Stabilize in Phases 1–7)

| Feature / Module | Primary Files | Highest Verified Status | Stabilization Notes |
| :--- | :--- | :--- | :--- |
| Project CRUD & IndexedDB persistence | `project-store.ts`, `dashboard-data.ts`, `dashboard.ts` | Automated-test verified | Needs real browser crash/refresh/quota/corruption testing. |
| GrapesJS canvas & block insertion | `editor/editor-config.ts`, `templates.ts`, `site-blocks.ts` | Automated-test verified | Needs full browser verification of drag-drop, nesting, selection, resize, undo/redo. |
| Styling controls & Style Manager | `editor/editor-config.ts`, `ui/inspector.ts`, `editor/grapesjs/css-props.ts` | Automated-test verified | Must verify Flex, Grid, Typography, Spacing, Borders, Shadows, Transforms, CSS vars in real browsers. |
| Responsive breakpoints & previews | `breakpoints.ts`, `ui/motion.ts` | Automated-test verified | Breakpoint isolation and mobile editing usability unverified on real devices. |
| Pages, SEO metadata & navigation | `page-settings.ts`, `editor/panels.ts`, `shared-layout.ts` | Automated-test verified | Multi-page export navigation, page reordering, and shared symbol sync need deep testing. |
| Reusable components (symbols) | `components-manager.ts`, `shared-layout.ts` | Automated-test verified | Unlink/rename/re-sync across pages needs browser verification. |
| Local asset library | `asset-manager.ts` | Automated-test verified | Only raster images (`png`/`jpeg`/`gif`/`webp`) are extracted in `site-export.ts`; videos/audio/other media & rename/replace workflows are incomplete. |
| Interactive states & CSS transitions/animations | `ui/state-preview.ts`, `interactions.ts`, `public/likha-motion.js` | Automated-test verified | Exported animation behavior and responsive animation controls need browser verification. |
| Basic static CMS | `cms-data.ts`, `cms.ts` | Automated-test verified | Works in Jest E2E; needs real-world multi-page blog verification & schema clarity. |
| Design tokens & Custom CSS | `design-tokens.ts`, `custom-css.ts` | Automated-test verified | Verify CSS cascade order and specificity conflicts in exported sites. |
| Safe Custom HTML & HTTPS embeds | `custom-html.ts` | Automated-test verified | Verify iframe sandbox restrictions and exported behavior. |
| Project import/export (`.likha.json`, `.zip`) | `project-format.ts`, `site-export.ts` | Automated-test verified | Format decision pending (`PROJECT-FORMAT-TDR.md`); SVG components currently rejected on import. |
| Undo/Redo, Context Menu, Command Palette | `ui/context-menu.ts`, `editor/palette-commands.ts`, `ui/command-palette.ts` | Automated-test verified | Must test undo/redo across copy/paste, symbol edits, page switches, and style changes. |
| Simple / Guided / Advanced modes & Tour | `ui/simple-mode.ts`, `ui/onboarding-tour.ts` | Automated-test verified | Verify mode switching never loses data or corrupts styles. |
| Structured Error Codes (`LW-*`) | `shared/error-codes.ts`, `ui/error-banner.ts` | Automated-test verified | Useful diagnostic foundation; retain. |

### B. Advanced & Unstable Platform Features (Freeze / Isolate Until Phase 8–9)

These systems are **preserved in source** (not deleted) but should be **frozen from new feature work** and **disabled/isolated from the core editor UX** in the first implementation milestone of Phase 1 so they cannot destabilize core editing:

| System | Primary Files | Current State | Highest Verified Status | Freeze / Isolation Action |
| :--- | :--- | :--- | :--- | :--- |
| **Plugin Marketplace (`/plugins`) & GitHub Sync** | `plugins.ts`, `plugins.ejs`, `plugin-host.ts`, `plugin-registry.ts`, `editor/plugins-panel.ts` | Implemented; makes live `api.github.com` fetches | Automated-test verified | Hide `/plugins` nav links and editor Plugins tab behind feature flag; freeze marketplace work until Phase 8. |
| **AI Website Assistant** | `connectors/ai-connector.ts`, `editor/ai-assistant.ts` | Experimental (Chrome Gemini Nano + BYOK) | Automated-test verified | Disable in editor & plugin host; conflicts with core focus and browser support is experimental. |
| **Zero-Backend Storefront & Cart** | `shared/store-data.ts`, `store.ts`, `store-runtime.ts`, `editor/store-panel.ts` | Implemented in M4.4; untested in real checkout flows | Automated-test verified | Hide Store panel & storefront blocks behind feature flag; keep `validateStore` for backward-compatible project loading. |
| **Client-Side Site Search** | `shared/search-index.ts`, `search.ts`, `search-runtime.ts` | Implemented in M4.4; untested in real multi-page sites | Automated-test verified | Hide search blocks & `#hashtag` inspector behind feature flag; keep `validateSearchConfig` for existing projects. |
| **Multi-User Collaboration & Durable Objects** | `collab-client.ts`, `editor/collab-dialogs.ts`, `server/vibe/collaboration.ts`, `server/vibe/collab-room.ts`, `0002_collaboration.sql` | Implemented in M3; **no real CRDT** (presence + chat + revision conflict only) | Automated-test verified (Miniflare) | Disable collab UI in editor (`collaborationEnabled: false`); preserve Worker/D1 code for Phase 9. |
| **Organizations & Granular Roles** | `server/vibe/organizations.ts`, `0003_orgs_and_publishing.sql`, org switcher in `dashboard.ts` | Implemented in M4; never tested with real multi-user accounts | Automated-test verified (Miniflare) | Hide org switcher behind feature flag (`organizationsEnabled: false`); preserve code for Phase 9. |
| **Cloud Workspaces & Auth (Worker + D1)** | `server/vibe/{index,auth,account,admin,projects,session,crypto}.ts`, `signin.ts`, `admin.ts`, `platform-client.ts` | Implemented & deployed to `web.getlikha.com`, but **lacks M5 quota guardrails** and real-world testing | Automated-test verified (Miniflare) | Keep local IndexedDB mode as primary stabilization target; restrict public production access (`OFFLINE-ACCESS-RECORD.md`). |
| **Direct Cloud Publishing (GitHub / CF Pages)** | `server/vibe/publishing.ts`, `server/vibe/github-auth.ts`, `publish-client.ts`, `editor/publish-dialog.ts` | Implemented in M4; mocked HTTP only, never verified against real GitHub/CF Pages | Automated-test verified (Miniflare) | Disable Publish dialog in editor (`publishingEnabled: false`); rely on standalone `.zip` export during Phases 1–7. |
| **Penpot Importer** | `connectors/penpot-connector.ts` | Experimental; lossy translation | Automated-test verified | Disable via plugin freeze; revisit in Phase 8. |
| **Booking / Template Marketplace** | None (only 4 static starters in `templates.ts`) | Not implemented | Not implemented | Explicitly postponed to Phase 9. |
| **Custom CSS Plugins (`.likha-plugin.json`)** | `css-plugins.ts` | Implemented in M2 | Automated-test verified | Keep code intact; evaluate under Phase 2 (Styling) and Phase 8 (Extensions). |

---

## 5. Known Bugs, Architectural Risks, and Technical Debt

### Concrete Bugs Discovered During Audit

1. **`silex-connector.ts` leaks `vibeStore` and `vibeSearch`:** `LIKHA_ONLY_KEYS` (lines 22–29) omits `vibeStore` and `vibeSearch`, causing those Likha-private keys to leak into exported Silex V3 `website.json` files.
2. **Inline SVG components rejected on project import (`project-format.ts:81`):** `validateProject` blocks `type: 'svg'` and `tagName: 'svg'`. While intended to prevent SVG XSS, it breaks legitimate vector icons in GrapesJS projects and templates if saved and re-imported.
3. **Asset export limited to base64 raster images (`site-export.ts:109`):** `extractAssets` only matches `data:image/(png|jpeg|gif|webp);base64,...`. Videos, audio, PDFs, and external/local non-raster assets are not bundled into `assets/` on export.
4. **Collaboration is not true concurrent editing:** `devs/ARCHITECTURE.md` claimed "Yjs/CRDT state sync", but `server/vibe/collab-room.ts` only implements WebSocket presence, selection broadcasts, and chat — document saves still rely on whole-project `PUT` with optimistic revision locking (`409 Conflict`).
5. **Disabled upstream test:** `editor/grapesjs/cms/liquid.test.ts` logs `THIS TEST IS DISABLED` and skips assertions.
6. **Broken markdown code block in `devs/guides/DEVELOPMENT.md` (lines 18–25):** Stray commands outside fenced block (fixed in this reset).

### Architectural Risks

1. **Monolithic `editor/vibe/index.ts` (1,140 lines):** Re-accumulated feature wiring for collaboration, publishing, store, search, AI, and plugins, making core editor stabilization harder to isolate and test.
2. **Ad-hoc top-level keys on `ProjectData`:** 8 unnamespaced keys (`vibeCms`, `vibeTokens`, `vibeCustomCss`, `vibeCssPlugins`, `vibeBreakpoints`, `vibeMeta`, `vibeStore`, `vibeSearch`) are attached directly to GrapesJS `ProjectData` without a versioned extension namespace or round-trip compatibility suite.
3. **Zero real-browser E2E test suite:** All 63 Jest suites run in `jsdom` (no real layout engine, CSS cascade, canvas iframe rendering, or pointer/touch events). Regressions in visual editing, Flex/Grid layout, and responsive breakpoints are invisible to CI.
4. **Live production Worker without M5 usage guardrails:** `likha-web` is deployed at `https://web.getlikha.com` with D1 `likha-web-prod`, while Cloudflare free-tier usage monitoring and 70/75/80% automatic circuit breakers have not been built.
5. **Cloud save size ceiling vs. local mode mismatch:** Local IndexedDB permits up to 8 MiB per project, while Cloud D1 caps projects at 512 KiB — projects with embedded base64 images built locally fail to save in cloud mode.
6. **Dual-codebase maintenance weight:** The repository carries legacy Silex Node/Express (`server/`), Rust (`server-rust/`), Tauri desktop (`desktop/`), and 14 upstream `grapesjs-plugins/*` alongside `editor/vibe/` and `server/vibe/`.

### Technical Debt

- Package name (`@asensado/silex-vibe`) and `package.json` repository URLs (`Asensado/Silex-Vibe`) are out of sync with `GetLikha/Likha-Web`.
- `ts-jest` emits a deprecation warning for `isolatedModules` in `jest.config.js`.
- `editor/assetUrl.test.ts` prints noisy `console.warn` output on every test run.
- No Playwright or WebDriver automated browser smoke suite exists yet.
- CSS specificity and cascade ordering between Design Tokens, CSS Plugins, GrapesJS component CSS, Interactions CSS, and Custom CSS have no automated visual regression checks.
