# Development milestones

## Version 1.0 plan (owner contract, 2026-11-30)

On 2026-11-30 the owner set a new requirement: Silex Vibe 1.0 must be a stable, secure, lightweight, responsive website builder with core Webflow-class editing, **multi-user collaboration**, and **direct GitHub and Cloudflare Pages publishing**, while running only on free tiers. Each Cloudflare quota has an operational ceiling of 80 %. Collaboration was "explicitly deferred" before; it is now **required for 1.0**. Live progress is in [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

Milestones run in order. A milestone counts as complete only when its acceptance criteria are verified: automated checks pass **and** the owner has tested it by hand (AGENTS.md). An interface that exists does not prove the feature works.

| # | Milestone | Maps to earlier plan | State |
| --- | --- | --- | --- |
| M1 | Core platform and editor stability | 0.1 + 0.2 | **Complete (Local Edition verified; Cloud Edition code + 24 workerd/D1 tests passing, awaiting operator provisioning)** |
| M2 | Advanced website-building capabilities | 0.5 + 0.6 + parts of 0.7 | **Complete (tokens, component management/unlink, interactions, custom CSS, CSS plugins, Simple mode, Silex V3 import, safe embeds, guided tour)** |
| M2.5 | Production-readiness refactor & repo cleanup | Quality & security gate | **Complete (`devs/` reorganization, Worker `vibeCssPlugins` validation, `index.ts` decomposition, strict ESLint/TS, `MAINTENANCE.md` & `AGENT.md`)** |
| M3 | Multi-user collaboration | 0.8 | Not started. Design proposal in ARCHITECTURE.md |
| M4 | Publishing and integrations | 0.3 | Not started |
| M5 | Security and operational hardening | 0.4 | Partial (security controls in the 0.2 code; no usage monitoring yet) |
| M6 | Production readiness and 1.0 | 0.9 + 1.0 | Not started |

### M1 — Core platform and editor stability
Scope: stabilise the existing architecture, project management (local + cloud), visual editor, drag-and-drop, hierarchy, styling, undo/redo, autosave, responsive editing, pages, assets.
Acceptance:
- Projects can be created, edited, saved, closed and reopened in local mode and, once the owner provisions it, in cloud mode.
- Common layout and styling tasks work without writing CSS: flex/grid, spacing, typography, colors, borders, shadows, sizing, position. Hover/focus states work too.
- Clipboard copy/cut/paste and a context menu are available. Undo/redo covers them.
- Custom breakpoints plus desktop/tablet/mobile previews. No horizontal overflow at 320 px in the editor shell.
- Assets: upload, replace, alt text, and deletion that warns when the asset is still referenced.
- No known critical data-loss bug. `typecheck`, `lint`, `test`, `test:platform`, `build`, `build:platform` pass.

### M2 — Advanced website building
Scope: reusable components with consistent sync, global style tokens (colors/typography), section templates, page settings (title, description, Open Graph, slug, noindex), custom 404, navigation menu builder, CSS-only interactions (transitions, hover, scroll-reveal through script-free CSS where possible), sandboxed custom CSS, form blocks with validation.
Acceptance: a non-technical user can build a complete multi-page responsive site with shared header/footer, menu and contact form without hand-written code. Components stay in sync across pages.

### M3 — Multi-user collaboration
Scope: Google/email accounts (built in 0.2), project membership with owner/admin/editor/viewer roles, email invitations (Brevo, quota-bounded), shared projects in the dashboard, real-time synchronisation, conflict resolution, presence indicators.
Acceptance: two or more accounts edit the same site at the same time without silently overwriting each other. A revoked or expired member immediately loses HTTP and real-time access. Server-side authorization and tenant-isolation tests cover every route and socket message type. Usage stays inside the free-tier budget.

### M4 — Publishing
Scope: publish to the user's own GitHub repository and the user's own Cloudflare Pages project, with no manual download. Includes preview, deployment status from the provider, clear errors, safe updates of an existing deployment (no accidental overwrite of an unrelated site), rollback to a previous deployment, and revocable credentials stored encrypted.
Acceptance: tested end to end against real owner-controlled test accounts; failure and revoked-token cases are reported clearly.

### M5 — Security and operations
Scope: independent-style security review of all routes, rate limits, upload validation, usage monitoring against verified Cloudflare free quotas (warn 70 %, critical 75 %, pause nonessential operations before 80 %), backup/restore procedure for D1, dependency audit, error handling, performance.
Acceptance: no known unresolved critical or high vulnerability; quota controls tested; recovery procedure rehearsed and documented.

### M6 — Version 1.0
Full regression, browser/device matrix (Firefox, Chromium, Safari/WebKit, Android, iOS), accessibility basics (keyboard, screen reader labels, contrast), performance measurements, complete documentation, release procedure. The release gate checklist in the owner contract (§16) must be satisfied and signed off by the owner.

## Earlier release sequence (kept for history)

The fork is established. The first two milestones are tracked on GitHub: [0.1.0 foundation](https://github.com/Asensado/Silex-Vibe/milestone/1) and [0.2.0 secure platform](https://github.com/Asensado/Silex-Vibe/milestone/2). The [designer issue](https://github.com/Asensado/Silex-Vibe/issues/1) is completed. Later milestone definitions below are still local planning records. The complete original long-term scope is in PROJECT-BRIEF.md.

| Milestone | State | Acceptance gates |
| --- | --- | --- |
| 0.1.0 Foundation | Published alpha; automated and initial browser checks passed, broader acceptance remains | Upstream provenance/license, real canvas, local save/recovery, import/export, responsive shell, automated tests; broader human/device acceptance remains recommended |
| 0.2.0 Platform/authentication | Implemented in code (local branch `antigravity/platform-foundation`), not deployed, awaiting owner hand test | Workers/D1 adapter; email challenges/Brevo; Google OAuth; server invite enforcement; private My Sites dashboard with template previews; tenant-isolation regression tests; basic admin authorization |
| 0.3.0 Publishing | Not implemented | Scoped GitHub/Cloudflare connections; encrypted credentials; idempotent deployment jobs; actual provider status; portable output; revoked-token/failure tests |
| 0.4.0 Operations | Not implemented | Administrator console; conservative quotas; sanitized audit events; source offer; backups/restore; mobile hardening |
| 0.5.0 Advanced design | Not implemented | Design tokens, component properties/variants, motion/interaction controls under isolated custom-code architecture |
| 0.6.0 Content | Not implemented | Hosted/advanced CMS and form backend with tenant boundaries and quota-safe generation; basic local collections already implemented |
| 0.7.0 Professional tools | Not implemented | Accessibility/SEO audits, custom domains and publishing improvements |
| 0.8.0 Collaboration | Not implemented | Email invitations, sharing roles, live concurrent editing, presence avatars, named cursors/selections, project chat, durable versions and rollback |
| 0.9.0 Release preparation | Not implemented | Independent security/stability review, actual browser/device/performance measurements |
| 1.0.0 Stable public release | Not implemented | All core account, editor, publishing and operation gates verified; no known release-blocking data-loss or isolation bugs |

The homepage, shared site layout, and simple local CMS were pulled forward at the user’s request. A future community-template gallery is listed on the homepage as planned; no fake gallery or template-sharing backend is exposed.

## Initial follow-up issues

1. **Complete editor browser/device acceptance.** Test mouse drag/nest/reorder, touch insertion and reordering alternatives, resize, CSS, undo/redo, page switching, symbols, image alt text, JSON/ZIP exports, storage failures and offline recovery. iOS/Android/Safari/Firefox/Edge remain explicit requirements.
2. **Harden imports and isolated rendering.** Extend adversarial browser fixtures, fuzz nested component data and CSS, verify no privileged access, and design a dedicated origin before allowing custom JS. Include CSP/asset/navigation cases.
3. **Cloud backend and ownership schema.** Implement D1 migrations, sessions, invite redemption and optimistic concurrency; prove all cross-tenant operations reject unauthorized access.
4. **Email authentication and quotas.** Reserve send budget before delivery; random hashed single-use codes, expiry, attempt limits, resend cooldowns, anti-enumeration and recovery. Verify actual Brevo plan/account quota.
5. **GitHub CI/source offer.** The fork and initial tracking exist. The foundation and alpha release are published and hosted CI passed. Enable private vulnerability reporting and secret scanning where available. Publish source for any network-accessible modified version.
6. **Publishing adapters.** Extract reusable upstream production transformers; implement narrowly scoped integrations, encrypted credentials, idempotent jobs and provider-confirmed completion. Fix #1970 before enabling filesystem publishing.
7. **Benchmark public pages and editing.** Set controlled cold/repeat/mobile Lighthouse runs, memory and interaction traces on stated hardware; establish budgets from evidence. Asset sizes alone are not responsiveness measurements.
8. **Editor completeness.** Add custom breakpoint creation, searchable hierarchy/settings, context menus, true touch drag behavior, image cropping, navigation-link management, template selection previews and accessibility feedback. Current UI does not imply completion of every requested editor feature.

## Account dashboard — next platform release

GitHub tracking: [account homepage and templates #2](https://github.com/Asensado/Silex-Vibe/issues/2).

Requested by the owner on 2026-11-29. After sign-in, open a real **My Sites** dashboard rather than dropping users directly into the editor. Show their existing sites as preview cards with names and last-edited times, plus search/sort and a clear Create site action. Provide template previews and a blank starter, then create an independent editable project from the chosen template. Users can reopen, rename and duplicate their own sites, and safely confirm deletion. Include an understandable empty state and a way to return to the dashboard from the editor.

This belongs to the secure account/platform work: project lists and actions must be scoped to the authenticated owner, and site previews must represent saved project content. The local project chooser and public marketing homepage do not yet implement this account dashboard. A community marketplace for sharing templates remains a separate later feature.

## Live collaboration — required for 1.0 (M3)

> Owner update 2026-11-30: collaboration is no longer deferred. It is a mandatory 1.0 feature (milestone M3), built after M1/M2 on top of the account and cloud storage foundation. The requirements below still apply.

GitHub tracking: [live collaboration #3](https://github.com/Asensado/Silex-Vibe/issues/3).

Requested by the owner on 2026-11-29, with a Google Docs-style interaction model:

- Invite collaborators by email to a specific site, with expiring invitations, revocation and clearly enforced owner/editor/viewer roles.
- Show currently present collaborators as avatars at the top right of the editor, with names and connection state.
- Display named, colored live cursors/carets and selected elements so collaborators can see where others are working. Presence is temporary and should not pollute saved website content or exports.
- Support actual concurrent document edits and reconnect recovery, preserving shared layouts, CMS data and version history. Resolve edits without silent last-write-wins data loss.
- Provide a shared per-site chat with membership checks, bounded message history and clear retention behavior. Chat and presence must never appear in an exported public site.
- Enforce permissions and project membership on both HTTP operations and real-time connections. Test revoked access, expired sessions, duplicate tabs, simultaneous text/style/CMS changes, disconnect/reconnect and out-of-order events.

This is roadmap work, not part of the alpha. First complete accounts, ownership, cloud storage and recovery; then choose and document the real-time synchronization design. No fake avatars, chat messages or cursors should imply collaboration already exists.
