# AGENTS.md — Likha Web AI Development Instructions

## 1. Project Mission & Core Philosophy

**Likha Web** (`https://github.com/GetLikha/Likha-Web`, `AGPL-3.0-only`) is a lightweight, open-source, mobile-first visual website builder based on **Silex** (`AGPL-3.0-only`) and **GrapesJS** (`BSD-3-Clause`), with third-party dependencies and plugins governed by their own respective licenses.

**Core philosophy:**
- **Reliability before features.**
- **Compatibility before customization.**
- **Upstream & open-source before custom code.**
- **Documentation before assumptions.**
- **Testing before releases.**

We would rather spend six months to over a year building a rock-solid, dependable visual website editor than ship dozens of half-verified platform features.

---

## 1.1 Silex-First, GrapesJS-First & Open-Source-Before-Custom Architecture

Likha Web's long-term engineering goal is to stay **leaner, cleaner, more maintainable, and less unnecessarily custom** by reusing proven upstream Silex, GrapesJS, and compatible open-source implementations wherever practical—without a wholesale rewrite, without breaking backward compatibility or existing projects, and without compromising Likha's product identity.

- **Open-source before custom:** Before building a new custom system, evaluate 2–3 maintained FOSS candidates against maintenance activity and project health, security and API stability, GrapesJS/Silex/Cloudflare compatibility, bundle size and upgrade cost, and each candidate's actual license, licensing obligations, redistribution requirements, and compatibility with Likha's `AGPL-3.0-only` licensing, distribution model, and intended usage. Do not make unsupported legal conclusions—flag uncertain licensing questions for owner/legal review. Do not add dependencies merely to replace a few lines of stable code.
- **Keep upstream clean and pinned:** Keep upstream Silex (`editor/grapesjs/*`, `grapesjs-plugins/*`) as close to upstream as practical and track exact immutable commit SHAs (currently `b159d24303b64923157ec77eaf68122a29e4ed46`) rather than moving branches. Isolate Likha-specific behavior in thin adapters under `editor/vibe/editor/`.
- **Silex monorepo plugins & verified licenses:** At pinned Silex commit `b159d24303b64923157ec77eaf68122a29e4ed46`, all 13 `grapesjs-plugins/*` workspace packages declare `AGPL-3.0-only` in `package.json` (10 include a local `AGPL-3.0` `LICENSE` file; `grapesjs-filter-styles`, `grapesjs-keymaps-dialog`, and `grapesjs-loading` rely on `package.json` and root `LICENSE`), and Silex `editor/grapesjs/*` files carry Silex Labs `AGPL-3.0-only` headers (helper/adapter files without headers inherit the repository `AGPL-3.0-only` license unless noted). `grapesjs` (`0.23.9`) is `BSD-3-Clause` (Artur Arseniev); never attribute Silex's `AGPL-3.0-only` license to GrapesJS or unrelated third-party dependencies (`MIT`, `BSD-3-Clause`, `MPL-2.0 OR Apache-2.0`, etc.). `grapesjs-symbols`, `grapesjs-css-variables`, `grapesjs-ai-capabilities`, and `grapesjs-data-source` live in the Silex monorepo (`grapesjs-plugins/*/src`); their standalone `@silexlabs/*` npm packages are frozen. Consume maintained monorepo source via thin adapters and explicitly test runtime compatibility with Likha's pinned `grapesjs` (`0.23.9`, since upstream declares `<0.23.0`).
- **Document retained custom code:** Whenever custom code is kept over an upstream alternative (e.g., script-disabled canvas security, local static CMS), document the reason clearly.

### Likha vs. Vibe Boundary

- **Likha** = the user-facing website builder, brand, homepage, dashboard, editor shell, 3 editor modes (**Simple**, **Guided**, **Advanced**), and accounts/cloud infrastructure.
- **Vibe** = reusable first-party technology, engines, adapters, and utilities powering Likha (e.g., DOM-free security validator, AI core, static exporter, local static CMS).
- Start Vibe modules as clean **internal modules** under `editor/vibe/shared/` and `editor/vibe/editor/`. Do **not** over-abstract ordinary app logic into premature packages, and do **not** disruptively rename existing paths or project keys (`editor/vibe/`, `server/vibe/`, `vibeCms`, `vibeTokens`, `vibeCustomCss`, `GetLikha/likha-plugin-*`) without an explicit migration adapter.

### Protected Product Surfaces (Non-Negotiable)

Never redesign, replace, simplify away, or break:
- Likha's **homepage** (`/`) and **dashboard** (`/dashboard`).
- Likha's **editor UI/UX** (layout, panels, inspector, topbar, styling, motion, responsive behavior, onboarding, keyboard shortcuts).
- All three editor modes: **Simple**, **Guided**, and **Advanced**.
- The **Photoshop-style floating AI card UI** (`editor/vibe/editor/ai-assistant.ts`), contextual/topbar AI entry points, and zero-cost-first provider workflow (Chrome Built-in AI / Gemini Nano, opt-in BYOK, local Ollama).
- All six independent `GetLikha/likha-plugin-{ai,silex,grapesjs,penpot,search,store}` repositories.

### Plugin Package Distribution (`@getlikha/*` — Stage A / Stage B Separation)

- The six independent `GetLikha/likha-plugin-*` GitHub repositories remain the canonical sources of truth.
- Distribution uses versioned `@getlikha/*` npm packages (SemVer, aligned 1:1 with GitHub Releases, published via **GitHub Actions OIDC Trusted Publishing**) pinned to exact versions in `Likha-Web/package.json` with a committed `pnpm-lock.yaml`.
- **npm provenance eligibility:** Automatic npm provenance generation via OIDC Trusted Publishing has strict eligibility requirements—verify current npm documentation at Stage A setup. In particular, automatic provenance requires **both** a **public** GitHub repository and a **public** npm package, execution on a **GitHub-hosted runner** (self-hosted runners are not eligible), `id-token: write` workflow permission, and an exact `package.json` `repository.url` match. Never promise automatic provenance for private repositories, non-public packages, or non-eligible runners.
- **Strict two-stage separation (each package and stage requires its own GitHub issue and owner approval):**
  - **Stage A (Publication):** Audit repo, verify license/metadata/tests, configure OIDC Trusted Publishing, pilot-publish, and verify provenance when eligible. Publishing does **not** authorize migrating `Likha-Web`.
  - **Stage B (Migration):** Evaluate one package at a time in `Likha-Web`, verify API/behavior parity, add thin adapters if needed, pass full regression checks, document rollback, and only then remove inline copies.

---

## 2. Current Scope: Core Editor Stabilization (Phases 0–7)

Until **Phase 7 (Core Beta & Hardening)** exit criteria are met and signed off, all engineering effort focuses strictly on the core website builder:

1. Project creation, opening, renaming, saving, recovery, and editor fundamentals.
2. Core elements, semantic hierarchy, and reusable components.
3. Predictable styling and design controls (Layout, Flexbox, Grid, Typography, Spacing, Borders, Backgrounds, Transforms, CSS variables, Custom CSS).
4. Mobile-first responsive design and breakpoint isolation.
5. Reliable local asset management.
6. Fundamental CSS states, transitions, and animations (working identically in exported sites).
7. Multi-page management, metadata/SEO, and navigation.
8. Simple, portable static CMS (collections, fields, entries, static detail pages).
9. Saving, autosave, crash recovery, and version history.
10. Portable project import/export and standalone static website generation (zero Likha runtime dependency).

### Frozen / Postponed Platform Systems (Do NOT expand during Phases 0–7)

Preserve existing code unless explicitly disabled/isolated, but **do not build new features** in:
- Plugin marketplace and runtime plugin installation (`/plugins`).
- Template marketplace.
- Storefront / e-commerce and site search plugins.
- Booking integrations.
- Multi-user collaboration and organizations.
- Cloud workspaces and direct cloud publishing (GitHub / Cloudflare Pages).
- AI assistants and experimental importers.

These systems return only in **Phase 8 (Community Extensibility)** and **Phase 9 (Advanced Platform Capabilities)** after the core editor is proven.

---

## 3. Mandatory Verification Status Taxonomy

Never claim a feature "works" or is "complete" simply because code exists or automated unit tests pass. Every status claim in docs, PRs, and summaries must use one of these five exact tiers:

1. **Implemented** — Code exists in the repository.
2. **Automated-test verified** — Relevant automated tests pass, including Jest (`jsdom`/node), Miniflare (`workerd` + D1), and Playwright E2E where applicable. Automated tests alone never qualify as manual, browser-accepted, or production verification.
3. **Manually verified** — A human has completed and verified the relevant workflow end-to-end.
4. **Browser verified** — Tested in an actual browser against a running build, with recorded evidence and browser-specific acceptance checks.
5. **Production verified** — Confirmed in an actual deployed environment.

Never promote a feature to a higher tier without recorded evidence in [`devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`](devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md).

---

## 4. How Agents Must Operate (Deliberate Engineering)

1. **Inspect before editing:** Read relevant documentation and source code before modifying anything. Never assume an existing implementation is correct.
2. **Single source of truth:** Read [`devs/AGENT.md`](devs/AGENT.md), [`devs/specs/DEVELOPMENT_STATUS.md`](devs/specs/DEVELOPMENT_STATUS.md), and [`devs/specs/ROADMAP.md`](devs/specs/ROADMAP.md) at the start of every session.
3. **Small, focused changes:** Work on one coherent milestone at a time. Avoid unrelated refactoring and never rewrite entire modules without a demonstrated need.
4. **Preserve working functionality:** Never silently discard unfinished or experimental work; isolate behind flags and document decisions.
5. **Tests alongside code:** Write automated tests with every fix or feature, and run relevant verification gates after meaningful changes (this repository uses `pnpm` and a `pnpm` workspace):
   - `pnpm security:secrets`
   - `pnpm typecheck`
   - `pnpm lint`
   - `pnpm test --runInBand`
   - `pnpm test:platform`
   - `pnpm build`
   - `pnpm benchmark:bundles`
   - `pnpm test:e2e` (Playwright real-browser suite)
6. **One GitHub Issue per step (Mandatory):** Create a dedicated GitHub Issue for every distinct step, bug fix, refactor, or documentation update (not just big milestones), and append step-by-step progress comments to that issue as work proceeds so human contributors have a complete engineering trail.
7. **Strict phase-by-phase testing & approval gate:** For every approved step, capture the baseline, implement only the approved scope, run all required automated verification gates, provide explicit manual verification instructions, and **stop for explicit owner sign-off** before starting the next phase or step.
8. **Token-efficient engineering:** Reuse existing audits, specs, and checklists instead of re-exploring the repository; prefer targeted file reads over broad scans; keep plans, issue updates, and summaries concise and actionable.
9. **Document architectural decisions:** If a change has significant long-term consequences (e.g., project format, storage schema, extension boundaries), write a Technical Decision Record in `devs/architecture/` before implementing.
10. **Stop and ask when uncertain:** If requirements are unclear or an action could be destructive, stop and ask the owner.

### Continuous Cleanup & 10-Step Safe Deletion Protocol

Codebase cleanup is an ongoing discipline, never a one-time mass deletion. Measure cleanup by **reduced duplication, clearer ownership, fewer unnecessary dependencies, and lower maintenance burden**—not raw line-count reduction. Classify every candidate into one of six categories before acting: **Retain**, **Reuse upstream**, **Consolidate**, **Refactor**, **Remove**, or **Investigate**.

Before deleting **any** file, directory, or dependency, complete all 10 safeguards:
1. Search the entire repository for direct and indirect references (`grep` / `tsc`).
2. Inspect static and dynamic `import()` paths.
3. Audit `package.json` scripts, `webpack*.js`, `tsconfig*.json`, `.github/workflows/ci.yml`, and `jest.config.js`.
4. Audit tests, fixtures, and runtime-loaded `public/` assets.
5. Verify upstream Silex/GrapesJS compatibility impact.
6. Assess merge/cherry-pick friction against `upstream` (`silexlabs/Silex`).
7. Preserve all original copyright notices, license headers (Silex `AGPL-3.0-only`, GrapesJS `BSD-3-Clause`, and third-party dependency notices), `LICENSE`, `THANKS.md`, and attribution requirements.
8. Document what the code does, why it is unnecessary, and what replaces it.
9. Run the full verification suite (`pnpm security:secrets`, `pnpm typecheck`, `pnpm lint`, `pnpm test --runInBand`, `pnpm test:platform`, `pnpm build`, `pnpm benchmark:bundles`, `pnpm test:e2e`).
10. Record the exact deleted paths and verification results in the dedicated GitHub issue.

---

## 5. Repository & Git Safety

- Always check branch, working tree, remotes, and recent commits before editing.
- Active stabilization branch: `stabilization/core-reset`.
- Keep `main` untouched; **never** merge into `main` without explicit owner approval.
- Never overwrite unrelated user changes, discard uncommitted work, delete branches, rewrite Git history, or force-push.
- Keep commits small, descriptive, and reviewable. Separate documentation/planning commits from code commits.
- Never commit secrets, credentials, tokens, or private user data.
- Preserve all original copyright notices, license headers, and attribution requirements across Silex (`AGPL-3.0-only`), GrapesJS (`BSD-3-Clause`), and third-party dependencies without misattributing Silex's license to other components.

---

## 6. Security & Infrastructure Boundaries

- **Canvas isolation:** Never add `allow-scripts` to the same-origin GrapesJS editor canvas (`sandbox="allow-same-origin"` only).
- **Zero client trust:** Treat all imported project files, HTML, CSS, and external inputs as untrusted. Reuse `editor/vibe/shared/security.ts` as the single source of truth.
- **Zero paid infrastructure:** Keep Likha Web free to operate. Do not introduce paid APIs, subscriptions, or paid cloud services without explicit owner approval.
- **Cloudflare free-tier ceiling (when cloud mode is active):** Treat 80% of any free-tier quota as a hard operational ceiling (70% warning, 75% critical, 80% stop nonessential operations). Never claim usage is monitored unless real monitoring exists.

---

## 7. Actions Requiring Explicit Owner Approval

**Always stop and request explicit approval before:**
- Deploying to production (`web.getlikha.com` / Cloudflare Worker `likha-web`).
- Modifying production Cloudflare infrastructure, DNS, Zero Trust Access, or Worker secrets.
- Running destructive database migrations or modifying production D1 (`likha-web-prod`).
- Changing OAuth credentials, permissions, or GitHub repository settings (including default branch).
- Deleting user data or existing project data.
- Introducing paid services or new platform features outside the core stabilization scope.
- Merging into `main`.

---

## 8. Documentation Maintenance

Keep these single-source-of-truth documents accurate before ending any substantial session:
- `AGENTS.md` — Permanent AI development rules (this file).
- `devs/AGENT.md` — Codebase map and strict engineering invariants.
- `devs/specs/DEVELOPMENT_STATUS.md` — Single source of truth for current verification status.
- `devs/specs/ROADMAP.md` — Long-term Phases 0–9 roadmap and exit criteria.
- `devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md` — Core test matrix and realistic test projects.
- `devs/ARCHITECTURE.md` — System architecture and security invariants.
- `devs/MAINTENANCE.md` — Human operations and rollback runbook.
- `CHANGELOG.md` — User-facing changes.
