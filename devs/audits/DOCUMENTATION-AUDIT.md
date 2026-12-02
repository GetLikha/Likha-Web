# Repository-Wide Documentation Audit

**Audit Date:** 2026-12-02  
**Branch:** `stabilization/core-reset`  
**Scope:** Every Markdown (`.md`) documentation file and configuration reference in the repository (**46 files audited**).

---

## 1. Verification Status Taxonomy (Single Source of Truth)

To eliminate overstatement and conflicting milestone claims, all Likha Web documentation now uses five explicit verification tiers:

1. **Implemented** — Code exists in the repository.
2. **Automated-test verified** — Relevant automated Jest (`jsdom`) or Miniflare (`workerd` + D1) tests pass.
3. **Manually verified** — A human has tested the functionality end-to-end.
4. **Browser verified** — Tested in an actual browser against a running build.
5. **Production verified** — Verified in a real deployed environment.

**Single Source of Truth Policy:**
- **Current status & verification baseline:** [`devs/specs/DEVELOPMENT_STATUS.md`](../specs/DEVELOPMENT_STATUS.md)
- **Long-term roadmap & phase exit criteria:** [`devs/specs/ROADMAP.md`](../specs/ROADMAP.md)
- **Permanent AI & engineering rules:** [`AGENTS.md`](../../AGENTS.md) and [`devs/AGENT.md`](../AGENT.md)
- **Testing matrix:** [`devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`](../testing/CORE-FUNCTIONALITY-CHECKLIST.md)

---

## 2. Complete Documentation Inventory & Audit Findings

### A. Root Repository Documentation (6 files)

| File | Pre-Audit Accuracy | Issues Discovered | Corrections Made |
| :--- | :--- | :--- | :--- |
| [`README.md`](../../README.md) | **Outdated / Conflicting** | Claimed status was `M2.5` with M3–M6 "Planned" (contradicting `DEVELOPMENT_STATUS.md` claiming M4.4 complete); cited stale test counts (`50 suites, 249 tests`, `24 platform tests` vs actual `63 suites / 290 tests` and `28 platform tests`); referenced competitor brand names ("Canva-style", "Webflow-style") violating branding rules; did not reflect core stabilization reset. | Rewritten to reflect core stabilization philosophy, 5-tier verification status, accurate baseline checks, frozen platform features, and links to single-source-of-truth docs. |
| [`AGENTS.md`](../../AGENTS.md) | **Outdated scope** | Oriented toward rapid autonomous feature delivery of multi-user collaboration, cloud publishing, and SaaS platform features rather than core editor stabilization, deliberate engineering, and strict verification tiers. | Rewritten to align with the Core Stabilization philosophy: reliability before features, 5-tier verification, feature freeze, production approval gates, and single-source-of-truth docs. |
| [`CHANGELOG.md`](../../CHANGELOG.md) | **Partially outdated** | Listed M4.4 Search/Store/Marketplace under `Unreleased` without noting M3, M4, M4.1–M4.3 or the core stabilization reset and freeze. | Updated `Unreleased` section to record the Core Stabilization & Documentation Reset cleanly while preserving historical release entries. |
| [`CONTRIBUTING.md`](../../CONTRIBUTING.md) | **Mostly accurate, minor drift** | Needed alignment with the stabilization branch workflow, 5-tier verification taxonomy, and core-first contribution rules. | Updated to align with stabilization rules and verification standards. |
| [`SECURITY.md`](../../SECURITY.md) | **Partially outdated** | Claimed cloud platform was "not yet deployed to production" (contradicted by live `likha-web` Worker at `web.getlikha.com`); omitted M4.2/M4.3 security updates (`SEAL_KEY`, `GITHUB_CLIENT_SECRET`, `CollabRoom` hardening, `LW-*` scrubbed logs). | Updated deployment status, secret list, and security boundaries accurately. |
| [`THANKS.md`](../../THANKS.md) | **Accurate (upstream)** | Upstream Silex community attributions intact; link `README.md#contributors` no longer matched root README anchor (upstream README moved to `devs/upstream/README.md`). | Preserved upstream attributions; noted upstream provenance. |

### B. Core Engineering Docs (`devs/` — 16 files)

| File | Pre-Audit Accuracy | Issues Discovered | Corrections Made |
| :--- | :--- | :--- | :--- |
| [`devs/AGENT.md`](../AGENT.md) | **Outdated / Conflicting** | Claimed `editor/vibe/index.ts` is ~540 lines (actually 1,140 lines); file map missed `plugins*`, `connectors/*`, `store*`, `search*`, `collab-client.ts`, `publish-client.ts`, `server/vibe/{collaboration,collab-room,organizations,github-auth,publishing}.ts`, `0002`/`0003` migrations; Rule 4.2 instructed agents to change GitHub's default branch automatically (conflicting with keeping `main` untouched). | Updated file map, removed automatic default-branch mutation rule, aligned with `AGENTS.md` stabilization rules and 5-tier verification. |
| [`devs/ARCHITECTURE.md`](../ARCHITECTURE.md) | **Outdated / Inaccurate** | Mermaid diagram omitted M3/M4 backend modules and `0002`/`0003` migrations; Section 5 described M3/M4 as "Planned" and falsely claimed "Yjs/CRDT state sync" (actual `collab-room.ts` is presence/chat + revision locking only); referenced "Canva-Style" and `.gjs-body` (actual remap is `.silex-page-body`). | Reconciled architecture diagrams with actual codebase, clearly separated active core vs frozen platform modules, fixed `.silex-page-body`, and linked to `PROJECT-FORMAT-TDR.md` and `EXTENSION-ECOSYSTEM-RESEARCH.md`. |
| [`devs/MAINTENANCE.md`](../MAINTENANCE.md) | **Partially outdated** | Used wrong `APP_ORIGIN` example (`https://app.getlikha.com` instead of `https://web.getlikha.com`); omitted `--env production`, `SEAL_KEY`, `GITHUB_CLIENT_SECRET`, `0002`/`0003` migrations, and temporary offline/maintenance procedure. | Updated origins, secrets, migrations, `--env production` commands, and added temporary offline/restore runbook link. |
| [`devs/specs/DEVELOPMENT_STATUS.md`](../specs/DEVELOPMENT_STATUS.md) | **Overstated verification** | Claimed M1–M4.4 were "Complete & verified" without distinguishing Automated-test verified from Manually/Browser/Production verified; listed stale Jest count (`62 suites / 286 tests` vs actual `63 suites / 290 tests`); next task pointed to M5 instead of core stabilization. | Rewritten as the single source of truth using the 5-tier verification taxonomy, accurate baseline metrics, and frozen-feature inventory. |
| [`devs/specs/ROADMAP.md`](../specs/ROADMAP.md) | **Severely outdated / Conflicting** | Still titled for "Silex Vibe", linked to `Asensado/Silex-Vibe`, marked M3 and M4 as "Not started" (contradicting `DEVELOPMENT_STATUS.md`), and used day-scale rapid milestones. | Replaced with the realistic 6–12+ month **Phases 0–9** roadmap with explicit exit criteria and small implementation milestones, preserving historical milestones in an archive section. |
| [`devs/specs/PROJECT-BRIEF.md`](../specs/PROJECT-BRIEF.md) | **Historical (superseded)** | Original 2026-11-29 Silex Vibe brief (1,249 lines). Still useful as historical context, but superseded by the Core Stabilization direction. | Preserved intact with a clear top banner marking it as a historical baseline superseded by `ROADMAP.md` and `AGENTS.md`. |
| [`devs/guides/DEVELOPMENT.md`](../guides/DEVELOPMENT.md) | **Broken syntax / Outdated** | Broken fenced code block at lines 18–25 (dangling `pnpm` lines outside fence); incomplete source map; still referenced `Asensado/Silex-Vibe` patterns. | Fixed broken markdown fence, updated source map and exact verification commands. |
| [`devs/guides/DEPLOYMENT.md`](../guides/DEPLOYMENT.md) | **Severely outdated** | Claimed `origin` is `Asensado/Silex-Vibe` (actually `GetLikha/Likha-Web`); claimed no Cloudflare resources or production domains exist (actually `web.getlikha.com` / `likha-web` / `likha-web-prod` are configured and deployed); cited stale `24` platform tests. | Reconciled repo remotes, documented actual `web.getlikha.com` deployment, linked `OFFLINE-ACCESS-RECORD.md`, and updated test counts. |
| [`devs/guides/PLATFORM-SETUP.md`](../guides/PLATFORM-SETUP.md) | **Outdated** | Called itself "0.2 alpha", claimed collaboration/publishing "remain outstanding", omitted `0002`/`0003` migrations, `COLLAB_ROOM`, `SEAL_KEY`, `GITHUB_CLIENT_ID`/`SECRET`, and `env.production`. | Updated with freeze notice (Cloud platform postponed until core editor is stable) and accurate schema/secret reference. |
| [`devs/guides/PLUGINS.md`](../guides/PLUGINS.md) | **Outdated** | Directed developers to register plugins in `editor/vibe/index.ts` (moved to `editor/vibe/editor/editor-config.ts` in M2.5); omitted `/plugins` marketplace freeze and Phase 8 extension research. | Corrected file path to `editor/vibe/editor/editor-config.ts`, documented marketplace freeze, and linked `EXTENSION-ECOSYSTEM-RESEARCH.md`. |
| [`devs/screenshots/README.md`](../screenshots/README.md) | **Historical / Partially stale** | Described only the 3 original `2026-11-29` Silex Vibe screenshots (`designer.jpg`, `homepage.jpg`, `cms.jpg`), omitting the newer `likha-editor.jpg`, `likha-home.png`, `likha-dashboard.png` files present in the same directory. | Updated to list all 6 screenshot files accurately and clarify they are not proof of manual/cross-browser QA. |
| [`devs/archive/DESIGNER-REVIEW.md`](../archive/DESIGNER-REVIEW.md) | **Historical archive** | Dated 2026-11-29; preserved as historical record. | Left untouched as historical archive. |
| [`devs/archive/UPSTREAM-INSPECTION.md`](../archive/UPSTREAM-INSPECTION.md) | **Historical archive** | Dated 2026-11-29; references old `docs/benchmarks/` path (relocated to `devs/benchmarks/` in M2.5). | Left untouched as historical archive. |
| [`devs/archive/VALIDATION.md`](../archive/VALIDATION.md) | **Historical archive** | Dated 2026-11-29; references old `docs/benchmarks/` path. | Left untouched as historical archive. |
| [`devs/upstream/README.md`](../upstream/README.md) | **Upstream reference** | Original Silex V3 README preserved for attribution/reference. | Left untouched. |
| [`devs/upstream/CONTRIBUTING.md`](../upstream/CONTRIBUTING.md) | **Upstream reference** | Original Silex V3 contributor guide preserved for upstream PRs. | Left untouched. |

### C. GitHub Templates & Non-Vibe Upstream Subprojects (24 files)

| Path(s) | Count | Audit Status | Notes |
| :--- | :---: | :--- | :--- |
| `.github/PULL_REQUEST_TEMPLATE.md` | 1 | Upstream Silex template | References `CONTRIBUTING.md#ai-tools-and-testing-by-hand` (anchor only exists in `devs/upstream/CONTRIBUTING.md`). Recommended for cleanup in Phase 1. |
| `.github/ISSUE_TEMPLATE/desktop-bug.md` | 1 | Upstream Silex Desktop template | Retained from upstream; not part of Likha Web browser core. |
| `desktop/README.md`, `desktop/dashboard/README.md` | 2 | Upstream Silex Desktop (Tauri v2 + Vue) | **Could not be verified** (Rust/Tauri system libraries not exercised; excluded from Likha Web browser build). |
| `server-rust/README.md` | 1 | Upstream Silex Rust server | **Could not be verified** (excluded from Likha Web browser build). Valuable storage design principle noted in `PROJECT-FORMAT-TDR.md`. |
| `grapesjs-plugins/**/*.md` (14 plugin folders) | 19 | Upstream GrapesJS/Silex plugin docs | Retained upstream source (`expression-input`, `grapesjs-advanced-selector`, `grapesjs-ai-capabilities`, `grapesjs-css-variables`, `grapesjs-data-source`, `grapesjs-filter-styles`, `grapesjs-fonts`, `grapesjs-keymaps-dialog`, `grapesjs-loading`, `grapesjs-notifications`, `grapesjs-storage-rate-limit`, `grapesjs-symbols`, `grapesjs-version-flow`). **Not bundled** in `dist/vibe/`; **could not be verified** independently in this audit. |

### D. Non-Markdown Config References Audited

| File | Issues Discovered | Action |
| :--- | :--- | :--- |
| `package.json` | `name` is `@asensado/silex-vibe`; `repository`/`homepage`/`bugs` point to `Asensado/Silex-Vibe`. | Documented as technical debt (do not rename `package.json` mid-audit without updating CI `--filter` and lockfile together in a dedicated PR). |
| `platform.env.example` | Missing `SEAL_KEY` (required by `github-auth.ts` / `publishing.ts` for encrypting provider tokens). | Documented; update when cloud platform resumes in Phase 9. |
| `.github/workflows/ci.yml` | Push trigger only watches `[main, 'codex/**']`; misses `stabilization/**`. | Documented as follow-up CI hygiene task. |

---

## 3. Conflicting Information Resolved

1. **Milestone status conflict:** `README.md` and `devs/specs/ROADMAP.md` claimed M3–M6 were "Planned / Not started" while `devs/specs/DEVELOPMENT_STATUS.md` claimed M3, M4, M4.1, M4.2, M4.3, and M4.4 were "Complete & verified". **Resolution:** Reconciled across all three documents using the 5-tier verification taxonomy — M3–M4.4 are **Automated-test verified** in code only, **not** manually/browser/production verified, and are now **frozen** while Phases 0–7 stabilize the core editor.
2. **Production deployment conflict:** `SECURITY.md` and `devs/guides/DEPLOYMENT.md` claimed no Cloudflare production resources existed, while `wrangler.platform.jsonc` and live Cloudflare deployments confirmed `likha-web` is deployed at `https://web.getlikha.com` with D1 `likha-web-prod`. **Resolution:** Documented accurately in `DEPLOYMENT.md`, `MAINTENANCE.md`, `SECURITY.md`, and `devs/audits/OFFLINE-ACCESS-RECORD.md`.
3. **Collaboration architecture conflict:** `devs/ARCHITECTURE.md` claimed "Yjs/CRDT state sync", whereas `server/vibe/collab-room.ts` only implements WebSocket presence/chat + whole-project revision locking. **Resolution:** Corrected `devs/ARCHITECTURE.md`.
4. **Plugin registration & CSS remap conflicts:** `PLUGINS.md` referenced `editor/vibe/index.ts` (moved to `editor-config.ts`), and `ARCHITECTURE.md` cited `.gjs-body` instead of `.silex-page-body`. **Resolution:** Corrected both.

---

## 4. Recommendations for Future Documentation Maintenance

1. **Enforce single source of truth:** Only `DEVELOPMENT_STATUS.md` holds live verification counts and milestone status; `README.md` and guides should link to it rather than duplicating test counts.
2. **Require evidence for status promotions:** Never upgrade a feature from `Automated-test verified` to `Manually verified` or `Browser verified` without recording the test date, browser/device, and checklist ID in `devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`.
3. **Audit docs at every phase exit:** Treat documentation reconciliation and internal link verification as a mandatory exit gate for every phase in `ROADMAP.md`.
4. **Separate upstream archive clearly:** Keep `devs/upstream/`, `devs/archive/`, `desktop/`, `server-rust/`, and `grapesjs-plugins/` clearly labeled as retained upstream sources so contributors never mistake them for active Likha Web runtime dependencies.
