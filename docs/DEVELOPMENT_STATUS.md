# Development status

Living checkpoint for whoever continues Silex Vibe development (human or agent). Read this together with [`ANTIGRAVITY.md`](../ANTIGRAVITY.md) and [`ROADMAP.md`](ROADMAP.md) before starting work. Update it before ending every work session.

**Last updated:** 2026-12-01 (Antigravity session 1: M2 enhanced with interactive Mouse/Gyro 3D tilt, magnetic pull, spotlight, scroll reveal/parallax, typewriter, and smooth page transitions)
**Current milestone:** Milestone 2 complete → Ready for Milestone 3 (see [ROADMAP.md](ROADMAP.md))
**Working branch:** `antigravity/m2-advanced-design` (pushed to `origin` = `GetLikha/Likha-Web`)
**Last verified commit:** M2 interactive motion commit (42 Jest suites / 226 tests, 23 platform tests, typecheck, lint, secret scan, static build, Worker dry-run passing)

## Repository state

| Item | State |
| --- | --- |
| Repository root | `/home/gabrielbuena/Documents/ChatGPT/Silex Vibe` |
| `origin` | `https://github.com/GetLikha/Likha-Web.git` (private repo created 2026-12-01; not pushed yet) |
| `silex-vibe` | `https://github.com/Asensado/Silex-Vibe.git` (earlier fork remote, `main` at `f7586a4`) |
| `upstream` | `https://github.com/silexlabs/Silex.git` (grafted at `b159d24`) |
| Local branches | `codex/foundation`, `codex/antigravity-handoff`, `antigravity/platform-foundation` (active, local) |
| Codex working tree | Recovered and committed locally in three commits on `antigravity/platform-foundation`: `eff3ef3` platform API, `999ef59` dashboard/sign-in/admin/palette, `c387323` export hardening. Working tree clean after commit. |
| Push status | Not pushed. Repository rules (`AGENTS.md`) require the owner to test by hand before anything is pushed. See "Owner hand-test checklist" below. |
| Git auth | No credential helper and no `gh` login on this machine. The agent sandbox has no network and treats `.git` as read-only, so each Git write needs the owner's approval. |

## Environment (inspected 2026-11-30)

- Node.js v26.13.1, npm 11.20.0. The docs target Node 24; everything below passed on 26.
- `pnpm` is **not on PATH**, although `package.json` pins `pnpm@10.34.4` and `node_modules` exists (installed earlier). `corepack` exists but would need network to fetch pnpm. Scripts were run with `npm run <script>`, which works for every Vibe script. `pnpm audit` and `pnpm install` could not run offline.
- Rust toolchain 1.95.0 is pinned by `rust-toolchain.toml` but not installed offline. WebKitGTK dev libraries are missing, so the desktop/Tauri build cannot run here. Desktop work is not part of the Vibe 1.0 scope.
- Wrangler 4.169.1 and Miniflare are installed as dev dependencies. Wrangler writes logs to `~/.config/.wrangler`, which is read-only inside the agent sandbox. Run it with `XDG_CONFIG_HOME=/tmp/wrangler-cfg WRANGLER_LOG_PATH=/tmp/wrangler-logs`.
- No `.env`/`.dev.vars` with real values is present (only `.env.default`/`.env.example` from upstream). No values were read or printed.

## Latest automated results (2026-11-30, tree = `c387323`)

| Check | Result |
| --- | --- |
| `security:secrets` | pass |
| `typecheck` (vibe + platform) | pass |
| `lint` (i18n + eslint) | pass |
| `test --runInBand` (Jest) | pass, 33 suites / 197 tests |
| `test:platform` (workerd + D1, mocked Google/Brevo) | pass, 23 tests |
| `build` (Vibe static build) | pass, 2 Webpack size warnings (editor engine chunk 1.08 MiB) |
| `build:platform` (Wrangler dry run) | pass when log paths are redirected (see above). Without the redirect it fails only because of the sandbox's read-only home config. |
| `benchmark:bundles` | home 3.4 KB JS / 14 KB JS+CSS; dashboard 73 KB / 87 KB; editor 1.30 MB / 1.38 MB |
| `pnpm audit` | not run (needs network) |

**Nobody has tested the platform/dashboard work in this tree by hand.** Codex recorded earlier local browser observations, but the code changed after them.

## Feature status summary

Legend: **Done**: implemented with automated coverage, still needs owner hand test. **Partial**: works in part. **Not started**. **Blocked**: needs an external action.

| Area | Status | Notes |
| --- | --- | --- |
| Visual editor (GrapesJS canvas, blocks, layers, pages, devices, inspector, undo/redo, duplicate/move/delete, clipboard, context menu, shortcuts) | Done (M1) | Added Copy/Cut/Paste/Duplicate/Wrap/Select-parent, right-click canvas context menu, cross-frame shortcuts, and Webflow-style layout blocks (Section, Flex row, 2-col grid, Button) |
| Styling controls (typography, colors, bg/gradients, border, shadow, sizing, spacing, position, flex/grid, states) | Done (M1) | Added `:hover`, `:focus`, `:active`, `:focus-visible` states + `aspect-ratio`, `object-fit`, `cursor`, `font-style`, `text-decoration`, `text-transform`, `background-image/size/position/repeat`, `align-self`, `flex-shrink`, `grid-column/row`, `filter` |
| Responsive design (desktop/tablet/mobile/reflow + custom breakpoints) | Done (M1) | Added custom breakpoints (up to 8 per project, persisted in `vibeBreakpoints`) |
| Pages, shared header/footer, CMS (local), SEO, slugs, 404 | Done (M1) | Added page duplication, custom URL slugs, meta description, Open Graph tags, `noindex`, and custom `404.html` page |
| Assets | Done (M1) | Added asset usage tracking (pages, CSS rules, CMS), safe deletion confirmation when referenced, image replacement, and validated HTTPS remote image URLs |
| Components (symbols) | Partial | Create component exists; editing/sync UX needs verification |
| Autosave + local recovery history | Done (0.1) | IndexedDB, expected-revision conflict detection, 20 versions |
| Static ZIP export | Done | Private project JSON now excluded; `_headers` CSP added |
| Dashboard / templates / command palette | Done, uncommitted until this session | Owner hand test outstanding |
| Worker + D1 accounts, sessions, email codes, Google OIDC, invites, admin | Done in code, not deployed | Blocked on owner Cloudflare/Google/Brevo setup for real verification |
| Cloud project storage + history | Done in code, not deployed | 512 KiB per site, 10 versions, quota checks in SQL |
| Usage monitoring vs Cloudflare quotas (70/75/80 %) | Not started | Design in ARCHITECTURE.md |
| Forms backend / spam protection | Not started | |
| Interactions / animations | Not started | Script-free CSS transitions only are feasible under current isolation |
| Multi-user collaboration (members, roles, invitations, live sync, presence) | Not started | Design proposal in ARCHITECTURE.md (Durable Objects) |
| GitHub publishing | Not started | |
| Cloudflare Pages publishing | Not started | |

## Known bugs / risks

1. Cloudflare Pages `/editor` was reported unavailable by the owner. Commit `f23abc8` fixes it in source; the live deployment state has not been checked.
2. `README.md` and `SECURITY.md` still describe the 0.1 static-only edition. They need to be reconciled with the 0.2 work.
3. `editor/vibe/index.ts` (818 lines) holds the editor shell, CMS wiring, save coordination and palette commands. Split it along those lines before it grows much more.
4. The editor bundle is 1.3 MB of initial JS. It is acceptable for an editor, but it should be lazy-loaded and measured.
5. The Worker serves both assets and the API, but `wrangler.platform.jsonc` has a placeholder D1 id. Deploying it as is would fail. This is intentional.

## Blockers needing the owner

- **Hand test before push** (AGENTS.md rule). Checklist below.
- **GitHub push authentication**: no credential helper on this machine. Options: `gh auth login` (GitHub CLI) or an SSH key added to the account. The owner runs these commands, not the agent.
- **Cloudflare / Google OAuth / Brevo** setup for any real platform verification (`docs/PLATFORM-SETUP.md`).
- **Decision**: the collaboration and publishing designs in ARCHITECTURE.md (Durable Objects; GitHub App vs fine-grained token).

## Owner hand-test checklist (for commits `eff3ef3`…`c387323`)

Run `npm run build && npm start`, open http://127.0.0.1:6805 in Firefox **and** Chromium, then:

1. **Home → dashboard**: click "Start building for free". You should land on `/dashboard` (local mode), not the editor.
2. **Templates**: create one site from each starter and one blank site. Each opens in the editor with the expected content.
3. **Rename** a site to an empty name, a single space, a 200-character name, and `<b>x</b>`. Expected: empty/space rejected; long name truncated or rejected; HTML shown as literal text, never rendered.
4. **Duplicate** a site, edit the copy, go back. The original is unchanged.
5. **Delete** a site: cancel once (still there), then confirm (gone).
6. **History**: edit a site several times (wait ~2 s between edits), open version history, restore an older version. You should get a new latest version with the old content. Download a version and re-import it.
7. **Import**: import a valid `.silex.json` export, then an empty file, a JPEG renamed to `.json`, and a JSON containing `<script>alert(1)</script>` in a page. Only the valid one is accepted, with no alert ever.
8. **Ctrl/Cmd+K** in the dashboard and inside the editor (with the canvas focused): search a page name, "padding", "export", a nonsense string. The matching command runs; nonsense shows "no results".
9. **Export ZIP**: unzip it. It has `index.html`, `_headers`, `README.txt`, `assets/` and **no** `project.silex.json`.
10. **Phone width**: devtools responsive mode at 320 px and 390 px on the dashboard and editor. No horizontal scrollbar, and the panels open and close.
11. **Two tabs**: open the same site in two tabs, edit in both. The second save shows a conflict message and nothing is silently overwritten.
12. **Sign-in page** `/signin` in local mode: it states that cloud sign-in is unavailable and shows no fake buttons that pretend to work.
13. **M1 Context menu, clipboard & shortcuts**: select a heading or card on the canvas, right-click it → test Copy, Paste, Cut, Duplicate, Wrap in container, Move up/down, Select parent, Delete. Also test `Ctrl/Cmd+C`, `Ctrl/Cmd+X`, `Ctrl/Cmd+V`, `Ctrl/Cmd+D`, `Ctrl/Cmd+Z`, `Esc` both on the canvas and while double-clicking text to verify inline typing is never hijacked.
14. **M1 Pseudo-states & styling**: select a button, switch selector state to `:hover`, change background color, then open Preview and hover over the button. Try `background-image: linear-gradient(...)`, `aspect-ratio`, `object-fit`, and `text-transform`.
15. **M1 Custom breakpoints**: click `+` next to Viewport, try invalid values (empty name, width `0`, width `9999`, text where a number is expected, duplicate name `Desktop`), then add `Laptop` (1024 / 1024), style an element on it, reload the page, and verify it persists. Remove it and confirm Desktop is re-selected.
16. **M1 Page SEO, slugs, duplicate & 404**: add a second page, open Page settings, try invalid slugs (`index`, `404`, `bad slug!`), set slug `about-us`, meta description, and `noindex`, duplicate the page, mark the copy as custom 404 (`404.html`), export ZIP and inspect `about-us.html` and `404.html`.
17. **M1 Asset library & safe delete**: upload an image, insert it on the canvas, verify the library shows `Used in 1 page`, click Delete and confirm the warning appears before removing. Also test adding a remote image URL with `javascript:alert(1)` and `http://` (rejected) vs `https://` (accepted).

Take your own screenshots for the PR. Report anything unexpected and it will be fixed before pushing.

## Active task

Handoff intake complete. Next: owner hand test and push decision, then Milestone 1 work.

## Next recommended tasks (in order)

1. Owner hand test of the 0.2 work, then push `antigravity/platform-foundation` and open a PR to `main` (owner approval to merge).
2. Reconcile README/SECURITY/CHANGELOG with the 0.2 state (docs only).
3. Milestone 1 editor gaps: clipboard copy/paste + context menu, hover/focus state styling, custom breakpoints, page settings (title, description, slug, 404), asset deletion with reference check.
4. Split `editor/vibe/index.ts` into save-coordinator / palette-commands / CMS-wiring modules (no behaviour change, tests first).
5. Usage-monitoring design spike: Cloudflare GraphQL Analytics availability for Workers/D1 on the free plan, plus app-side counters.
