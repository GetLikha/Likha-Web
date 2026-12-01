<div align="center">

<img src="logos/likha-mark.svg" alt="Likha Web" width="52" height="52" />

# Likha Web

### Design without limits. Own everything you build.

*A fast, open-source visual website builder — and the flagship app of the **[Likha](https://getlikha.com)** online presence suite.*

<p>
  <a href="https://github.com/GetLikha/Likha-Web/issues"><img src="https://img.shields.io/badge/stage-0.2.0--alpha.1-0038A8?style=flat-square" alt="Stage: 0.2.0-alpha.1" height="20" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-6a8f76?style=flat-square" alt="License: AGPL-3.0-only" height="20" /></a>
  <a href="https://getlikha.com"><img src="https://img.shields.io/badge/suite-Likha-0a1113?style=flat-square" alt="Part of the Likha Suite" height="20" /></a>
  <a href="https://github.com/silexlabs/Silex"><img src="https://img.shields.io/badge/based%20on-Silex%20%26%20GrapesJS-566973?style=flat-square" alt="Based on Silex & GrapesJS" height="20" /></a>
</p>

<p>
  <a href="#the-philosophy">Philosophy</a> ·
  <a href="#crafted-for-real-web-design">Features</a> ·
  <a href="#try-it-in-60-seconds">Quick Start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#engineering-documentation">Docs</a> ·
  <a href="#roadmap-to-10">Roadmap</a> ·
  <a href="#credits--license">License</a>
</p>

</div>

---

## A new home for your ideas.

*Likha* means **"to create"** in Filipino.

For years, building a serious website meant choosing between two frustrating extremes: locked-in SaaS builders with steep monthly subscriptions, or hand-coding every layout from scratch. **Likha Web** is built to end that trade-off.

It brings the precision of a modern, Webflow-class visual designer — Flexbox, CSS Grid, interactive `:hover`/`:focus` states, custom breakpoints, global design tokens, reusable components, Custom CSS plugins, safe HTTPS embeds, shared layouts, SEO controls, and a built-in CMS — into a lightweight, privacy-respecting open-source app that exports clean, portable HTML and CSS you own forever.

> [!NOTE]
> **Honest status (`0.2.0-alpha.1`, Milestone 2.5):** The **Local Edition** runs today in any modern browser with zero setup. The **Cloud Workspace Edition** (Cloudflare Worker + D1 accounts, Google/email sign-in, and cloud project history) is implemented in source and covered by 24 automated `workerd` + D1 integration tests, awaiting operator provisioning ([`devs/guides/PLATFORM-SETUP.md`](devs/guides/PLATFORM-SETUP.md)). Multi-user collaboration and direct GitHub/Cloudflare Pages publishing are next on the 1.0 roadmap.

---

## The philosophy

| | |
| :--- | :--- |
| **Free to use. Free to operate.**<br>No paywalled breakpoints, no per-seat tax, no forced subscriptions, and no AI upsells. Both the app and its cloud architecture are engineered to run cleanly on free tiers. | **Your files. Your hosting.**<br>Export a standalone static ZIP at any time. Your published site has zero Likha runtime (except optional motion effects when enabled), zero tracking scripts, and zero vendor lock-in. |
| **Approachable up front. Real CSS underneath.**<br>Switch smoothly between **Simple** (Canva-style), **Guided**, and **Advanced** modes over the exact same project. Every visual slider writes clean, standards-compliant CSS. | **Security by architecture.**<br>The editor canvas runs script-disabled, previews run in an opaque sandbox, imports and cloud saves are validated against XSS, CSS injection, and prototype pollution, and private project backups stay out of public site ZIPs. |

---

## Crafted for real web design

### Visual Workspace, Modes & Styling
- **Three seamless modes** — Start in **Simple** (Canva-style floating toolbar + first-time guided tour), switch to **Guided** (Webflow-style inspector), or unlock full **Advanced** CSS controls on the exact same project.
- **Full visual canvas** with drag-and-drop, tap-to-insert, inline text editing, nested Navigator layers, and instant layer & property search.
- **Right-click context menu & keyboard shortcuts** — Copy, Cut, Paste, Duplicate, Wrap in container, Move up/down, Select parent (`Esc`), Undo/Redo, and a `Ctrl/Cmd+K` command palette that works even while focused inside the canvas.
- **Real interactive states & motion** — Design `:hover`, `:focus`, `:active`, and `:focus-visible` visually, plus pure-CSS hover/entrance animations and optional GPU-accelerated motion effects.
- **Global design tokens & Custom CSS plugins** — Define `:root` color/font/size tokens, write project-wide Custom CSS, enable curated CSS packs (Glassmorphism, Gradient Mesh, Editorial Prose, Neo-Brutalist), or import `.css` / `.likha-plugin.json` packs.

### Responsive, Pages, Content & Assets
- **Built-in & custom breakpoints** — Desktop (`1280px`), Tablet (`768px`), Mobile (`390px`), Reflow (`320px`), plus up to 8 custom project breakpoints with FLIP viewport transitions.
- **Multi-page sites, SEO & safe embeds** — Duplicate pages, set custom URL slugs, SEO titles, meta descriptions, Open Graph tags, `noindex`, custom `404.html`, sanitized Custom HTML, and strictly sandboxed HTTPS embeds (Google Maps, Forms, Calendly, YouTube, Vimeo).
- **Reusable components & shared layouts** — Sync site-wide headers/footers automatically, create linked components, rename, or unlink instances.
- **Built-in Local CMS & Safe Asset Library** — Manage collections and drafts, generate static detail pages, and track image usage across pages, CSS rules, and CMS entries before deleting.

### Built-in Data Safety
- **Atomic autosave & version history** — IndexedDB autosaving with expected-revision conflict detection plus 20 local recovery snapshots (10 in cloud mode).
- **Portable backups & Silex V3 import** — Export/import `.likha.json` (backward-compatible with `.silex.json`) and experimental Silex V3 (`website.json`) imports.
- **Clean static ZIP exports** — Includes `index.html`, extracted `assets/`, and a strict least-privilege `_headers` CSP configuration while keeping private drafts and editable project JSON out of your public upload.

---

## Inside Likha Web

<p align="center">
  <img src="devs/screenshots/likha-editor.jpg" alt="Likha Web visual editor workspace in dark mode with blocks, live canvas, and style inspector" width="100%" />
</p>

| Homepage | Site Dashboard & Starters |
| :---: | :---: |
| <img src="devs/screenshots/likha-home.png" alt="Likha Web homepage" /> | <img src="devs/screenshots/likha-dashboard.png" alt="Likha Web site dashboard and starter templates" /> |

---

## Try it in 60 seconds

Requires **Node.js 24+** (tested on Node 24 & 26).

```sh
git clone https://github.com/GetLikha/Likha-Web.git
cd Likha-Web
npm install
npm run build && npm start
```

Open **[http://127.0.0.1:6805](http://127.0.0.1:6805)** for the homepage, **[http://127.0.0.1:6805/dashboard](http://127.0.0.1:6805/dashboard)** for your site dashboard, or **[http://127.0.0.1:6805/editor](http://127.0.0.1:6805/editor)** to jump straight into the designer.

<details>
<summary><strong>Developer, testing & Cloudflare platform commands</strong></summary>

```sh
# Quality & security checks
npm run security:secrets    # Scan source for credential patterns
npm run typecheck           # Type-check browser editor + Cloudflare Worker
npm run lint                # i18n sync check + ESLint (strict on vibe codebase)
npm run test -- --runInBand # Jest unit & DOM test suite (50 suites, 249 tests)
npm run test:platform       # Local workerd + D1 auth & isolation suite (24 tests)

# Builds & bundle size tracking
npm run build               # Production browser bundle → dist/vibe/
npm run build:platform      # Cloudflare Worker dry-run bundle (never deploys)
npm run benchmark:bundles   # Measure initial JS/CSS bytes per route → devs/benchmarks/

# Local Worker + D1 development (copy platform.env.example → .dev.vars)
npm run dev:platform
```

> If `pnpm` (`10.34.4`) is installed, you can substitute `pnpm` for `npm run` on all commands above.

</details>

---

## Architecture

Likha Web ships a modular browser application (`editor/vibe/`) on top of the retained Silex & GrapesJS engine, with a pluggable storage adapter that switches automatically between **browser-local IndexedDB** and the optional **same-origin Cloudflare Worker + D1** platform (`server/vibe/`).

```mermaid
flowchart LR
  U["Browser (editor/vibe/)"] -->|"Static mode"| IDB[("IndexedDB\nLocal Projects & History")]
  U -->|"Cloud mode (/api/*)"| W["Cloudflare Worker (server/vibe/)\nAuth · CSRF · Shared Validation"]
  W --> D1[("Cloudflare D1\nUsers · Sessions · Chunked Versions")]
  U -->|"Export"| ZIP["Standalone Static Site (.zip)\nHTML · CSS · assets/ · _headers"]
  U -->|"Backup"| BAK["Editable Project (.likha.json)"]
```

---

## Engineering Documentation

All internal engineering docs, guides, specs, runbooks, and assets live in [`devs/`](devs/):

| Document | Purpose |
| :--- | :--- |
| [`devs/ARCHITECTURE.md`](devs/ARCHITECTURE.md) | System architecture, Mermaid data-flow diagrams, and security boundaries |
| [`devs/MAINTENANCE.md`](devs/MAINTENANCE.md) | Human sustainment runbook: hotfixes, D1 migrations, deployments & troubleshooting |
| [`devs/AGENT.md`](devs/AGENT.md) | AI agent handover: file map, M2.5 cleanup changelog, and strict engineering rules |
| [`devs/guides/DEVELOPMENT.md`](devs/guides/DEVELOPMENT.md) | Local development setup, scripts, and testing workflow |
| [`devs/guides/DEPLOYMENT.md`](devs/guides/DEPLOYMENT.md) | Static Pages & Cloudflare Worker deployment guide |
| [`devs/guides/PLATFORM-SETUP.md`](devs/guides/PLATFORM-SETUP.md) | Operator provisioning for Cloudflare D1, Google OAuth, and Brevo |
| [`devs/guides/PLUGINS.md`](devs/guides/PLUGINS.md) | Custom CSS plugin & `.likha-plugin.json` authoring guide |
| [`devs/specs/ROADMAP.md`](devs/specs/ROADMAP.md) | Full Milestone 1–6 roadmap and Version 1.0 acceptance criteria |
| [`devs/specs/DEVELOPMENT_STATUS.md`](devs/specs/DEVELOPMENT_STATUS.md) | Live session checkpoint, verification status, and manual test checklists |
| [`SECURITY.md`](SECURITY.md) | Threat model, canvas isolation, and vulnerability reporting |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Contribution workflow and manual testing requirements |

---

## Roadmap to 1.0

Development progresses in structured milestones tracked in GitHub Issues:

| Milestone | Focus | Tracking | Status |
| :--- | :--- | :---: | :---: |
| **M1** | Core platform, Likha Web brand, Webflow-class editor stability, states, breakpoints, SEO/404, safe assets | [#1](https://github.com/GetLikha/Likha-Web/issues/1) | ![Complete](https://img.shields.io/badge/status-complete-6a8f76?style=flat-square) |
| **M2 / M2.5** | Design tokens, component unlink/rename, interactions, CSS plugins, Simple mode, Silex V3 import, guided tour, production refactor | [#2](https://github.com/GetLikha/Likha-Web/issues/2) | ![Complete](https://img.shields.io/badge/status-complete-6a8f76?style=flat-square) |
| **M3** | Multi-user collaboration — roles, email invites, Durable Object live sync & presence | [#3](https://github.com/GetLikha/Likha-Web/issues/3) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |
| **M4** | Direct publishing to GitHub & Cloudflare Pages (zero manual ZIP uploads) | [#4](https://github.com/GetLikha/Likha-Web/issues/4) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |
| **M5** | Security hardening & Cloudflare free-tier usage guardrails (70 / 75 / 80% ceiling) | [#5](https://github.com/GetLikha/Likha-Web/issues/5) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |
| **M6** | Version 1.0 release gate — cross-browser/device matrix, accessibility, performance & production launch | [#6](https://github.com/GetLikha/Likha-Web/issues/6) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |

---

## Credits & License

**Likha Web** is built by **[Likha](https://getlikha.com)** (initiated under Asensado) and is based on **[Silex](https://github.com/silexlabs/Silex)** by lexoyo and the Silex Labs foundation, powered by **[GrapesJS](https://grapesjs.com/)**.

This project is free software licensed under the **GNU Affero General Public License v3.0 only (`AGPL-3.0-only`)** — see [`LICENSE`](LICENSE) and [`THANKS.md`](THANKS.md). Upstream copyright notices, license terms, and commit history are preserved in full.
