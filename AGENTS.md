# AGENTS.md — Likha Web AI Development Instructions

## 1. Project Mission & Core Philosophy

**Likha Web** (`https://github.com/GetLikha/Likha-Web`) is a lightweight, open-source, mobile-first visual website builder based on **Silex** and **GrapesJS** (`AGPL-3.0-only`).

**Core philosophy:**
- **Reliability before features.**
- **Compatibility before customization.**
- **Documentation before assumptions.**
- **Testing before releases.**

We would rather spend six months to over a year building a rock-solid, dependable visual website editor than ship dozens of half-verified platform features.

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
2. **Automated-test verified** — Relevant automated Jest (`jsdom`) or Miniflare (`workerd` + D1) tests pass.
3. **Manually verified** — A human has tested the workflow end-to-end.
4. **Browser verified** — Tested in an actual browser against a running build.
5. **Production verified** — Verified in a real deployed environment.

Never promote a feature to a higher tier without recorded evidence in [`devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`](devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md).

---

## 4. How Agents Must Operate (Deliberate Engineering)

1. **Inspect before editing:** Read relevant documentation and source code before modifying anything. Never assume an existing implementation is correct.
2. **Single source of truth:** Read [`devs/AGENT.md`](devs/AGENT.md), [`devs/specs/DEVELOPMENT_STATUS.md`](devs/specs/DEVELOPMENT_STATUS.md), and [`devs/specs/ROADMAP.md`](devs/specs/ROADMAP.md) at the start of every session.
3. **Small, focused changes:** Work on one coherent milestone at a time. Avoid unrelated refactoring and never rewrite entire modules without a demonstrated need.
4. **Preserve working functionality:** Never silently discard unfinished or experimental work; isolate behind flags and document decisions.
5. **Tests alongside code:** Write automated tests with every fix or feature, and run relevant verification gates after meaningful changes:
   - `npm run security:secrets`
   - `npm run typecheck`
   - `npm run lint`
   - `npm test -- --runInBand`
   - `npm run test:platform`
   - `npm run build`
   - `npm run benchmark:bundles`
   - `npm run test:e2e` (Playwright real-browser suite)
6. **One GitHub Issue per step (Mandatory):** Create a dedicated GitHub Issue for every distinct step, bug fix, refactor, or documentation update (not just big milestones), and append step-by-step progress comments to that issue as work proceeds so human contributors have a complete engineering trail.
7. **Document architectural decisions:** If a change has significant long-term consequences (e.g., project format, storage schema, extension boundaries), write a Technical Decision Record in `devs/architecture/` before implementing.
8. **Stop and ask when uncertain:** If requirements are unclear or an action could be destructive, stop and ask the owner.

---

## 5. Repository & Git Safety

- Always check branch, working tree, remotes, and recent commits before editing.
- Active stabilization branch: `stabilization/core-reset`.
- Keep `main` untouched; **never** merge into `main` without explicit owner approval.
- Never overwrite unrelated user changes, discard uncommitted work, delete branches, rewrite Git history, or force-push.
- Keep commits small, descriptive, and reviewable. Separate documentation/planning commits from code commits.
- Never commit secrets, credentials, tokens, or private user data.
- Preserve all upstream `AGPL-3.0-only` licensing, copyright notices, and Silex/GrapesJS attributions.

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
