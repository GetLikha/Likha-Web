# Development Status (Single Source of Truth)

> **Single source of truth** for Likha Web's current engineering state, verification evidence, and active phase. Read together with [`AGENTS.md`](../../AGENTS.md), [`devs/AGENT.md`](../AGENT.md), and [`ROADMAP.md`](ROADMAP.md).

**Last updated:** 2026-12-02  
**Active phase:** **Phase 1 — Core Stabilization & Browser Verification** (Milestones 1.1–1.2 complete: CI fixed, Playwright Chromium harness + 7 smoke tests passing, centralized feature-flag freeze implemented, `index.ts` refactored to 917 lines; Cloudflare Zero Trust Access `#33` blocked awaiting owner dashboard setup)  
**Active branch:** `stabilization/core-reset`  
**Production deployment (`web.getlikha.com`):** Live Cloudflare Worker `likha-web` (`d148b0a2-354b-41cb-8ace-5b75a71d2521`); Cloudflare Zero Trust Access restriction **blocked awaiting owner Cloudflare Dashboard setup** (see [`devs/audits/OFFLINE-ACCESS-RECORD.md`](../audits/OFFLINE-ACCESS-RECORD.md), Issue `#33`).

---

## 1. Verification Status Categories

Every capability below is classified strictly by its **highest evidenced tier**:

- **Implemented:** Code exists in the repository.
- **Automated-test verified:** Relevant automated Jest (`jsdom`) or Miniflare (`workerd` + D1) tests pass.
- **Manually verified:** A human has tested the workflow end-to-end.
- **Browser verified:** Verified in an actual browser against a running build.
- **Production verified:** Verified in a real deployed environment.

---

## 2. Automated Verification Baseline (2026-12-02)

| Check | Result | Notes |
| :--- | :--- | :--- |
| `node scripts/check-secrets.mjs` | **Pass** | 0 secret signatures |
| `tsc --noEmit -p tsconfig.vibe.json && tsc --noEmit -p tsconfig.platform.json` | **Pass** | 0 TypeScript errors |
| `extract-i18n.mjs --check` + `eslint "{editor,server,common}/**/*.ts"` | **Pass** | 0 errors, 0 warnings |
| Jest (`--runInBand`, `jsdom` + node) | **Pass** | **64 suites / 293 tests** (+1 suite / +3 tests in `feature-flags.test.ts`; 1 upstream test `liquid.test.ts` remains disabled upstream) |
| `node scripts/test-platform.mjs` (`workerd` + D1 + `CollabRoom`) | **Pass** | **29 / 29 tests** (includes default-disabled 403 route guard verification) |
| `node scripts/measure-bundles.mjs` | **Pass** | `index.html`: 16,275 B; `dashboard.html`: 55,378 B (down from 139,209 B); `editor.html`: 1,481,725 B |
| Playwright Chromium (`npm run test:e2e`) | **Pass** | **7 / 7 tests** (startup, project creation, edit/undo, save/reload, responsive/390px overflow, static ZIP export, feature-freeze isolation) |
| Manual / Cross-Browser / Real-Device QA | **Not completed** | Tracked in [`CORE-FUNCTIONALITY-CHECKLIST.md`](../testing/CORE-FUNCTIONALITY-CHECKLIST.md) |

---

## 3. Core Editor Capabilities (Active Stabilization Scope — Phases 1–7)

| Area | Highest Verified Status | Known Gaps / Notes |
| :--- | :--- | :--- |
| Project CRUD & IndexedDB persistence (`project-store.ts`, `dashboard.ts`) | **Automated-test verified** | Needs real browser crash/refresh/quota/corruption verification (`CORE-A*`, `CORE-I*`). |
| Visual canvas, blocks, selection, drag-drop, undo/redo (`editor-config.ts`, `index.ts`) | **Automated-test verified** | `index.ts` regrew to 1,140 lines; real browser drag/drop, nesting, and undo/redo unverified. |
| Styling controls, Layout, Flex, Grid, Typography, Tokens, Custom CSS | **Automated-test verified** | Needs real browser CSS cascade and layout verification (`CORE-C*`). |
| Responsive breakpoints & mobile editor shell (`breakpoints.ts`) | **Automated-test verified** | Breakpoint isolation and real phone/tablet usability unverified (`CORE-D*`). |
| Local Asset Library (`asset-manager.ts`) | **Automated-test verified** | Export only extracts base64 raster images (`png`/`jpeg`/`gif`/`webp`); video/other media & rename/replace incomplete (`CORE-E*`). |
| Interactive states, transitions & animations (`state-preview.ts`, `interactions.ts`) | **Automated-test verified** | Exported animation parity unverified in real browsers (`CORE-F*`). |
| Multi-page management, SEO metadata, shared header/footer, symbols | **Automated-test verified** | Needs end-to-end multi-page export & link verification (`CORE-G*`). |
| Basic Static CMS (`cms-data.ts`, `cms.ts`) | **Automated-test verified** | Needs real multi-page blog test project (`PROJ-03`, `CORE-H*`). |
| Import/Export (`.likha.json`, `.zip`, Silex V3 import) | **Automated-test verified** | Project format TDR proposed ([`PROJECT-FORMAT-TDR.md`](../architecture/PROJECT-FORMAT-TDR.md)); inline SVG rejected on import (`project-format.ts:81`). |
| Structured Error Codes (`LW-*`) & Diagnostics (`shared/error-codes.ts`) | **Automated-test verified** | Retained as diagnostic foundation. |

---

## 4. Frozen / Postponed Platform Systems (Phases 8–9)

These systems exist in source and pass automated unit/Miniflare tests, but are **frozen from new feature development** and queued for clean UI/runtime isolation in Phase 1 so the core editor can be stabilized without interference:

| System | Highest Verified Status | Freeze Rationale |
| :--- | :--- | :--- |
| Plugin Marketplace (`/plugins`) & GitHub release sync | **Automated-test verified** | Premature before core editor & sandboxed extension API (Phase 8–9). |
| AI Website Assistant (`ai-connector.ts`, `ai-assistant.ts`) | **Automated-test verified** | Experimental; out of scope for core stabilization (Phase 9). |
| Zero-Backend Storefront & Client-Side Site Search | **Automated-test verified** | Added rapidly in M4.4 without real-world checkout/search verification (Phase 9). |
| Multi-User Collaboration (`collab-room.ts`, `collaboration.ts`) | **Automated-test verified** | Presence/chat + revision locking only (not true CRDT); unverified in real multi-user sessions (Phase 9). |
| Organizations & Granular Roles (`organizations.ts`) | **Automated-test verified** | Unverified with real multi-user accounts (Phase 9). |
| Cloud Workspaces & Auth (`server/vibe/*`, D1) | **Automated-test verified** | Lacks Cloudflare free-tier usage guardrails (70/75/80% ceiling); local mode is primary during stabilization (Phase 9). |
| Direct Cloud Publishing (GitHub / Cloudflare Pages) | **Automated-test verified** | Mocked HTTP only; never verified against real GitHub/CF Pages accounts (Phase 9). |
| Penpot Importer (`penpot-connector.ts`) | **Automated-test verified** | Experimental, lossy translation (Phase 8/9). |

---

## 5. Completed in Phase 1 So Far (2026-12-02)

- **CI Fixed (`#34`):** Updated `.github/workflows/ci.yml` to trigger on `stabilization/**` pushes & PRs and execute Playwright Chromium E2E tests.
- **Playwright Real-Browser Harness & Smoke Suite (`#35`, `#36`):** Configured `@playwright/test` (`playwright.config.ts`, `devs/testing/PLAYWRIGHT.md`) and verified 7/7 Chromium smoke tests (`e2e/core-editor.spec.ts`).
- **Two Real Bugs Caught & Fixed (`#40`, `#41`):** Fixed `scripts/serve-vibe.mjs` crash on Cloudflare `! Content-Security-Policy` detach directives in `public/vibe-headers`, and fixed `?notour=1` being stripped by `history.replaceState()` before the onboarding tour check in `editor/vibe/index.ts`.
- **Centralized Feature-Flag Freeze (`#37`):** Added DOM-free `editor/vibe/shared/feature-flags.ts` (all 8 frozen platform flags default to `false`), isolated client UI/init via lazy-loaded `editor/vibe/editor/frozen-integrations.ts`, enforced HTTP 403 server-side guards in `server/vibe/index.ts`, and brought both `dashboard.html` (55 KiB) and `editor.html` (1,481 KiB) back under CI bundle budgets.
- **Incremental `editor/vibe/index.ts` Refactor (`#38`):** Reduced `index.ts` from 1,140 → 917 lines by extracting `frozen-integrations.ts`, `preview-controller.ts`, and `project-dialogs.ts`.

## 6. Next Recommended Actions

1. **Owner action (`#33`):** Configure Cloudflare Zero Trust Access for `web.getlikha.com` in the Cloudflare Dashboard per [`OFFLINE-ACCESS-RECORD.md`](../audits/OFFLINE-ACCESS-RECORD.md), then run the unauthenticated verification loop.
2. **Phase 1, Milestone 1.3:** Expand Playwright + manual browser verification to GrapesJS drag-and-drop nesting, selection outlines, keyboard shortcuts, copy/cut/paste, and `CORE-A*` / `CORE-B*` checklist items.
