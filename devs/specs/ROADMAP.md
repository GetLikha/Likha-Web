# Likha Web Long-Term Roadmap

**Philosophy:** Reliability before features. Compatibility before customization. Documentation before assumptions. Testing before releases.  
**Horizon:** 6 to 12+ months, organized into deliberate phases with strict exit criteria. If a phase needs more time, extend the phase rather than compromising its exit criteria.

Live verification progress is tracked in [`DEVELOPMENT_STATUS.md`](DEVELOPMENT_STATUS.md) and [`devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`](../testing/CORE-FUNCTIONALITY-CHECKLIST.md).

---

## Overview

| Phase | Focus | Estimated Duration | Status |
| :--- | :--- | :---: | :--- |
| **Phase 0** | Stabilization & Audit | 1–2 weeks | **Complete** |
| **Phase 1** | Editor Fundamentals | 4–8 weeks | **In progress (1.1–1.2 complete; `#33` Access gate pending owner dashboard action)** |
| **Phase 2** | Styling & Responsive Design | 4–8 weeks | Not started |
| **Phase 3** | Assets & Interactions | 3–6 weeks | Not started |
| **Phase 4** | Pages & Static CMS | 4–8 weeks | Not started |
| **Phase 5** | Persistence, Project Compatibility & Version History | 4–8 weeks | Not started |
| **Phase 6** | Static Website Generation & Export | 3–6 weeks | Not started |
| **Phase 7** | Core Beta & Hardening | 6–10 weeks | Not started |
| **Phase 8** | Community Extensibility | Ongoing (post-Core Beta) | Research only ([`EXTENSION-ECOSYSTEM-RESEARCH.md`](../architecture/EXTENSION-ECOSYSTEM-RESEARCH.md)) |
| **Phase 9** | Advanced Platform Capabilities | Long-term (post-Phase 8) | Frozen / Postponed |

---

## Phase 0: Stabilization and Audit (1–2 weeks)

- [x] Create and push `stabilization/core-reset` branch.
- [x] Complete repository & architecture audit ([`REPOSITORY-AND-ARCHITECTURE-AUDIT.md`](../audits/REPOSITORY-AND-ARCHITECTURE-AUDIT.md)).
- [x] Complete repository-wide documentation audit ([`DOCUMENTATION-AUDIT.md`](../audits/DOCUMENTATION-AUDIT.md)) and reconcile all docs.
- [x] Establish comprehensive testing checklist ([`CORE-FUNCTIONALITY-CHECKLIST.md`](../testing/CORE-FUNCTIONALITY-CHECKLIST.md)).
- [x] Evaluate project format ([`PROJECT-FORMAT-TDR.md`](../architecture/PROJECT-FORMAT-TDR.md)) and extension ecosystem ([`EXTENSION-ECOSYSTEM-RESEARCH.md`](../architecture/EXTENSION-ECOSYSTEM-RESEARCH.md)).
- [ ] Apply owner-approved temporary access restriction to `web.getlikha.com` ([`OFFLINE-ACCESS-RECORD.md`](../audits/OFFLINE-ACCESS-RECORD.md)).
- [ ] Owner review and sign-off on Phase 0 plan.

**Exit criteria:** The project has an accurate, evidence-based understanding of its current state, a clean documentation baseline, and an approved stabilization plan.

---

## Phase 1: Editor Fundamentals (4–8 weeks)

### Proposed Small Implementation Milestones
- **1.1 — Freeze & Isolate Platform Features:** Hide/disable `/plugins`, AI assistant, Storefront, Search, Collaboration, Organizations, and Direct Publish behind explicit feature flags while preserving all source code; slim `editor/vibe/index.ts`.
- **1.2 — Repo & CI Hygiene:** Update `package.json` metadata (`GetLikha/Likha-Web`), fix `.github/workflows/ci.yml` branch triggers, and add a real-browser Playwright smoke harness.
- **1.3 — GrapesJS Selection, Nesting & Drag-Drop Reliability:** Fix selection outlines, nested element selection, drag-and-drop insertion indicators, reordering, and panel/canvas recentering.
- **1.4 — Undo/Redo, Clipboard & Context Menus:** Verify and harden Undo/Redo, Copy/Cut/Paste/Duplicate, keyboard shortcuts (inside and outside canvas), and context menus.
- **1.5 — Core Elements & Tree Integrity:** Verify Sections, Containers, Divs, Headings, Paragraphs, Links, Buttons, Lists, Forms, Inputs, Tables, Navbars, Footers, and resolve inline SVG import policy.
- **1.6 — Phase 1 Manual & Browser Verification:** Complete `CORE-A*` and `CORE-B*` checklist items and build `PROJ-01` (Personal Portfolio).

**Exit criteria:** Users can reliably create, edit, manipulate, save, and reopen basic websites in real browsers without data loss or broken DOM hierarchy.

---

## Phase 2: Styling and Responsive Design (4–8 weeks)

### Proposed Small Implementation Milestones
- **2.1 — Layout & Box Model Controls:** Audit and stabilize width/height/min/max, margins/padding, positioning, z-index, overflow, and visibility.
- **2.2 — Flexbox & CSS Grid Workbench:** Ensure visual Flex and Grid controls generate clean, predictable CSS without fighting the editor.
- **2.3 — Typography, Appearance, Tokens & Custom CSS:** Verify fonts, line-height, letter-spacing, borders, shadows, transforms, `:root` tokens, and CSS cascade predictability.
- **2.4 — Mobile-First Breakpoints & Isolation:** Verify Desktop, Laptop, Tablet, Mobile (`390px`), Reflow (`320px`), and custom breakpoints so edits at one breakpoint never corrupt another.
- **2.5 — Mobile Editor Usability & Exported CSS Audit:** Test editing on real mobile/tablet viewports and inspect exported CSS independently of the editor.
- **2.6 — Phase 2 Manual & Browser Verification:** Complete `CORE-C*` and `CORE-D*` checklist items and build `PROJ-04` (Responsive Landing Page).

**Exit criteria:** Users can build polished, mobile-first responsive layouts without unexpected styling regressions or horizontal overflow.

---

## Phase 3: Assets and Interactions (3–6 weeks)

### Proposed Small Implementation Milestones
- **3.1 — Local Asset Library Completeness:** Support image/video/supported media management, renaming, replacing, deduplication, alt text, dimensions, and broken-reference detection.
- **3.2 — Asset Persistence & Export Consistency:** Ensure all supported local media survives save, reopen, import, and static ZIP export cleanly.
- **3.3 — CSS States & Transitions:** Verify `:hover`, `:focus`, `:active`, `:focus-visible`, transitions, timing, delays, and transforms.
- **3.4 — Basic Animations & Export Parity:** Verify entrance/hover animations and `prefers-reduced-motion` inside the editor, preview, and independently hosted exported sites.
- **3.5 — Phase 3 Manual & Browser Verification:** Complete `CORE-E*` and `CORE-F*` checklist items.

**Exit criteria:** Media assets and fundamental CSS states, transitions, and animations survive saving, reopening, and standalone export reliably.

---

## Phase 4: Pages and Static CMS (4–8 weeks)

### Proposed Small Implementation Milestones
- **4.1 — Multi-Page Management & Ordering:** Stabilize creating, renaming, duplicating, deleting, reordering pages, Home page (`index.html`) selection, and `404.html`.
- **4.2 — Reusable Components & Shared Layouts:** Stabilize linked symbols, shared headers/footers, rename/unlink flows, and page-level vs. shared CSS scoping.
- **4.3 — Navigation & SEO Metadata:** Verify internal/external links, per-page titles, descriptions, Open Graph tags, and `noindex`.
- **4.4 — Basic Static CMS Hardening:** Stabilize collections, field definitions, entry CRUD, drafts, list bindings, and static detail page generation.
- **4.5 — Phase 4 Manual & Browser Verification:** Complete `CORE-G*` and `CORE-H*` checklist items and build `PROJ-02` (Small Business Site) and `PROJ-03` (Multi-Page Blog with Static CMS).

**Exit criteria:** Users can build and export complete multi-page websites with shared components, working navigation, and build-time static CMS content.

---

## Phase 5: Persistence, Project Compatibility, and Version History (4–8 weeks)

### Proposed Small Implementation Milestones
- **5.1 — Round-Trip Test Harness:** Build exhaustive automated round-trip tests covering every checklist item in [`PROJECT-FORMAT-TDR.md`](../architecture/PROJECT-FORMAT-TDR.md) §5.
- **5.2 — Canonical Format Finalization:** Implement Option 4 (canonical GrapesJS `ProjectData` + minimal versioned `likha` envelope) with lossless v1 `.likha.json`, `.silex.json`, raw GrapesJS JSON, and Silex V3 import support. Fix `silex-connector.ts` key-stripping bug.
- **5.3 — Autosave, Crash Recovery & Corruption Handling:** Test and harden browser refresh, accidental closure, multi-tab conflicts, interrupted saves, and storage quota exhaustion.
- **5.4 — Version History & Safe Restore:** Verify snapshot creation, browsing, diff/labeling, and non-destructive restore across large projects.
- **5.5 — Phase 5 Manual & Browser Verification:** Complete `CORE-I*` and `CORE-J*` checklist items.

**Exit criteria:** Projects remain portable, backward-compatible, crash-recoverable, and free of silent data loss.

---

## Phase 6: Static Website Generation and Export (3–6 weeks)

### Proposed Small Implementation Milestones
- **6.1 — Clean HTML, CSS & JS Generation:** Audit generated HTML validity, CSS deduplication, optional motion JS footprint, and `_headers` CSP.
- **6.2 — Standalone Hosting Verification:** Verify exported ZIPs on multiple static hosts (local HTTP server, GitHub Pages, Cloudflare Pages, Netlify) with zero Likha runtime dependencies.
- **6.3 — Eleventy (11ty) Export Feasibility Prototype (Optional):** Evaluate clean SSG source bundle export for build-time extensibility.

**Exit criteria:** Exported websites function identically and independently of the Likha editor across modern browsers.

---

## Phase 7: Core Beta and Hardening (6–10 weeks)

### Proposed Small Implementation Milestones
- **7.1 — Complex Project Stress Testing:** Build and verify `PROJ-05` (8+ pages, 500+ nodes, components, assets, animations, CMS).
- **7.2 — Cross-Browser & Real-Device Matrix:** Full manual verification on Chromium, Firefox, Desktop Safari/WebKit, iOS Safari, and Android Chrome.
- **7.3 — Security, Accessibility & Performance Audit:** Audit XSS/CSP/sanitization, keyboard navigation, ARIA/contrast, startup latency, and memory usage.
- **7.4 — Private Beta & Documentation Polish:** Gather feedback from private testers, resolve high-priority bugs, and finalize user/contributor docs.

**Exit criteria:** The core editor is dependable, fast, accessible, and verified enough for a public Core Beta release.

---

## Phase 8: Community Extensibility (Post-Core Beta)

Begin **only after Phase 7 exit criteria are met**. Guided by [`EXTENSION-ECOSYSTEM-RESEARCH.md`](../architecture/EXTENSION-ECOSYSTEM-RESEARCH.md):
- Sandboxed JS/TS Extension SDK (opaque iframe / Worker JSON-RPC with capability permissions).
- Documented adapter for compatible GrapesJS plugins and Silex client plugins.
- Build-time SSG integrations (Eleventy / 11ty) and out-of-browser CLI/service hooks (including JVM/Java pipelines).

---

## Phase 9: Advanced Platform Capabilities (Long-Term)

Resume **only after the core editor and extension architecture are proven**:
- Cloudflare free-tier usage telemetry and 70/75/80% circuit-breaker guardrails.
- Cloud workspaces, accounts, and organizations.
- True conflict-free multi-user collaboration.
- Direct publishing (GitHub / Cloudflare Pages).
- Plugin marketplace, template marketplace, storefront, search, booking, and optional AI extensions.

---

## Historical Note (Superseded Rapid Milestones)

Between 2026-11-29 and 2026-12-01, rapid alpha milestones (`0.1.0`, `0.2.0-alpha.1`, `M1`–`M4.4`) were implemented on `antigravity/*` branches. Those branches remain preserved in Git history, and their implementation status is inventoried in [`REPOSITORY-AND-ARCHITECTURE-AUDIT.md`](../audits/REPOSITORY-AND-ARCHITECTURE-AUDIT.md). This roadmap supersedes the earlier day-scale milestone schedule.
