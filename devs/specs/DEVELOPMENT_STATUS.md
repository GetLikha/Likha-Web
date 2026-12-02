# Development Status (Single Source of Truth)

> **Single source of truth** for Likha Web's current engineering state, verification evidence, and active phase. Read together with [`AGENTS.md`](../../AGENTS.md), [`devs/AGENT.md`](../AGENT.md), and [`ROADMAP.md`](ROADMAP.md).

**Last updated:** 2026-12-02  
**Active phase:** **Phase 0 — Stabilization and Audit** (Initial audit, documentation reset, and long-term planning complete; awaiting owner review before Phase 1 code isolation begins)  
**Active branch:** `stabilization/core-reset` (based on `antigravity/m4-4-search-and-store` @ `01f3837c5`)  
**Production deployment (`web.getlikha.com`):** Live Cloudflare Worker `likha-web` (`d148b0a2-354b-41cb-8ace-5b75a71d2521`); temporary public access restriction **pending owner approval** (see [`devs/audits/OFFLINE-ACCESS-RECORD.md`](../audits/OFFLINE-ACCESS-RECORD.md)).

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
| Jest (`--runInBand`, `jsdom` + node) | **Pass** | **63 suites / 290 tests** (1 upstream test `liquid.test.ts` is disabled upstream) |
| `node scripts/test-platform.mjs` (`workerd` + D1 + `CollabRoom`) | **Pass** | **28 / 28 tests** (mocked external HTTP) |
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

## 5. Completed in Phase 0 (2026-12-02)

- Created and pushed dedicated stabilization branch `stabilization/core-reset`.
- Completed repository & architecture audit ([`devs/audits/REPOSITORY-AND-ARCHITECTURE-AUDIT.md`](../audits/REPOSITORY-AND-ARCHITECTURE-AUDIT.md)).
- Completed repository-wide audit of all 46 documentation files ([`devs/audits/DOCUMENTATION-AUDIT.md`](../audits/DOCUMENTATION-AUDIT.md)) and corrected conflicting/outdated docs.
- Created comprehensive testing matrix and 5 realistic test projects ([`devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`](../testing/CORE-FUNCTIONALITY-CHECKLIST.md)).
- Authored Project Format TDR ([`devs/architecture/PROJECT-FORMAT-TDR.md`](../architecture/PROJECT-FORMAT-TDR.md)).
- Authored Community Extension Ecosystem Research ([`devs/architecture/EXTENSION-ECOSYSTEM-RESEARCH.md`](../architecture/EXTENSION-ECOSYSTEM-RESEARCH.md)).
- Identified production Worker deployment (`likha-web` at `web.getlikha.com`) and prepared reversible offline access options ([`devs/audits/OFFLINE-ACCESS-RECORD.md`](../audits/OFFLINE-ACCESS-RECORD.md)).
- Rewrote `AGENTS.md`, `devs/AGENT.md`, `README.md`, and `devs/specs/ROADMAP.md` to align with the 6–12+ month core stabilization plan.

---

## 6. Next Recommended Actions (Awaiting Owner Review)

1. **Owner decision on production offline access:** Choose Option A (Cloudflare Zero Trust Access), Option B (full 503 maintenance page), or Option C (app-only 503 gate) in [`OFFLINE-ACCESS-RECORD.md`](../audits/OFFLINE-ACCESS-RECORD.md).
2. **Owner review of Phase 0 deliverables & Project Format TDR:** Confirm Option 4 (canonical GrapesJS `ProjectData` + minimal versioned envelope in Phase 5).
3. **Begin Phase 1, Milestone 1.1:** Isolate/disable frozen platform features behind clean feature flags and slim `editor/vibe/index.ts` without breaking any core tests.
