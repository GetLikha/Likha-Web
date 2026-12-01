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
  <a href="#roadmap-to-10">Roadmap</a> ·
  <a href="#credits--license">License</a>
</p>

</div>

---

## A new home for your ideas.

*Likha* means **"to create"** in Filipino.

For years, building a serious website meant choosing between two frustrating extremes: locked-in SaaS builders with steep monthly subscriptions, or hand-coding every layout from scratch. **Likha Web** is built to end that trade-off.

It brings the precision of a modern, Webflow-class visual designer — Flexbox, CSS Grid, interactive `:hover`/`:focus` states, custom breakpoints, shared layouts, SEO controls, and a built-in CMS — into a lightweight, privacy-respecting open-source app that exports clean, portable HTML and CSS you own forever.

**Likha Web** is the first branch of the broader **[Likha](https://getlikha.com)** platform: an all-in-one online presence suite evolving from an independent web studio into open tools for websites, branding, content, and publishing.

> [!NOTE]
> **Honest status (`0.2.0-alpha.1`):** The **Local Edition** runs today in any modern browser with zero setup. The **Cloud Workspace Edition** (Cloudflare Worker + D1 accounts, Google/email sign-in, and cloud project history) is implemented in source and covered by automated integration tests, awaiting operator provisioning (`docs/PLATFORM-SETUP.md`). Multi-user collaboration and direct GitHub/Cloudflare Pages publishing are on the 1.0 roadmap below.

---

## The philosophy

| | |
| :--- | :--- |
| **Free to use. Free to operate.**<br>No paywalled breakpoints, no per-seat tax, no forced subscriptions, and no AI upsells. Both the app and its cloud architecture are engineered to run cleanly on free tiers. | **Your files. Your hosting.**<br>Export a standalone static ZIP at any time. Your published site has zero Likha runtime, zero tracking scripts, and zero vendor lock-in. |
| **Approachable up front. Real CSS underneath.**<br>Switch smoothly between Guided and Advanced controls over the exact same project. Every visual slider writes clean, standards-compliant CSS. | **Security by architecture.**<br>The editor canvas runs script-disabled, previews run in an opaque sandbox, imports are sanitized against XSS and prototype pollution, and private project backups stay out of public site ZIPs. |

---

## Crafted for real web design

### Visual Workspace & Styling
- **Full visual canvas** with drag-and-drop, tap-to-insert, inline text editing, nested Navigator layers, and instant layer & property search.
- **Right-click context menu & keyboard shortcuts** — Copy, Cut, Paste, Duplicate, Wrap in container, Move up/down, Select parent (`Esc`), Undo/Redo, and a `Ctrl/Cmd+K` command palette that works even while focused inside the canvas.
- **Real interactive states** — Design `:hover`, `:focus`, `:active`, and `:focus-visible` visually with live canvas state preview.
- **Modern CSS controls** — Flexbox, CSS Grid, spacing, sizing, `aspect-ratio`, `object-fit`, typography, `background-image` gradients & library picker, borders, shadows, filters, and transitions.

### Responsive by Default
- **Built-in viewports** — Desktop (`1280px`), Tablet (`768px`), Mobile (`390px`), and Reflow (`320px`) with automatic viewport fitting and zoom controls.
- **Custom breakpoints** — Add up to 8 custom project breakpoints (e.g., Laptop `1024px`, Ultrawide `2560px`) saved directly in your project.

### Pages, Content & Assets
- **Multi-page sites & SEO** — Duplicate pages, set custom URL slugs, write SEO titles, meta descriptions, Open Graph tags, toggle `noindex`, and designate a custom `404.html` page.
- **Shared headers & footers** — Linked site-wide symbols stay synchronized across every regular and CMS page automatically.
- **Built-in Local CMS** — Create content collections, write plain-text entries, keep private drafts out of public exports, and generate static detail pages and collection lists automatically.
- **Safe Asset Library** — Upload PNG, JPEG, WebP, or GIF images (or link validated `https://` URLs), replace images in one click, and see live usage counts across pages, CSS rules, and CMS entries before deleting anything.

### Built-in Data Safety
- **Atomic autosave & version history** — IndexedDB autosaving with expected-revision conflict detection (so two open tabs never silently overwrite each other) plus 20 local recovery snapshots (10 in cloud mode).
- **Portable `.likha.json` backups** — Export and re-import full editable projects (backward-compatible with earlier `.silex.json` files).
- **Clean static ZIP exports** — Includes `index.html`, extracted `assets/`, and a strict script-disabled `_headers` CSP configuration, while keeping private drafts and editable project JSON out of your public upload.

---

## Inside Likha Web

<p align="center">
  <img src="docs/screenshots/likha-editor.jpg" alt="Likha Web visual editor workspace in dark mode with blocks, live canvas, and style inspector" width="100%" />
</p>

| Homepage | Site Dashboard & Starters |
| :---: | :---: |
| <img src="docs/screenshots/likha-home.png" alt="Likha Web homepage" /> | <img src="docs/screenshots/likha-dashboard.png" alt="Likha Web site dashboard and starter templates" /> |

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
npm run security:secrets   # Scan source for credential patterns
npm run typecheck          # Type-check browser editor + Cloudflare Worker
npm run lint               # i18n sync check + ESLint
npm run test -- --runInBand # Jest unit & DOM test suite (37 suites, 211 tests)
npm run test:platform      # Local workerd + D1 auth & isolation suite (23 tests)

# Builds & bundle size tracking
npm run build              # Production browser bundle → dist/vibe/
npm run build:platform     # Cloudflare Worker dry-run bundle (never deploys)
npm run benchmark:bundles  # Measure initial JS/CSS bytes per route

# Local Worker + D1 development (requires local .dev.vars; see docs/PLATFORM-SETUP.md)
npm run dev:platform
```

> If `pnpm` (`10.34.4`) is installed, you can substitute `pnpm` for `npm run` on all commands above.

</details>

---

## Architecture

Likha Web ships a clean, isolated browser application (`editor/vibe/`) on top of the retained Silex & GrapesJS engine, with a pluggable storage adapter that switches automatically between **browser-local IndexedDB** and the optional **same-origin Cloudflare Worker + D1** platform (`server/vibe/`).

```mermaid
flowchart LR
  U["Browser (Likha Web UI)"] -->|"Static mode"| IDB[("IndexedDB\nLocal Projects & History")]
  U -->|"Cloud mode (/api/*)"| W["Cloudflare Worker\nAuth · CSRF · Validation"]
  W --> D1[("Cloudflare D1\nUsers · Sessions · Versioned Chunks")]
  U -->|"Export"| ZIP["Standalone Static Site (.zip)\nHTML · CSS · assets/ · _headers"]
  U -->|"Backup"| BAK["Editable Project (.likha.json)"]
```

<details>
<summary><strong>Key project documents</strong></summary>

| Document | Purpose |
| :--- | :--- |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Full Milestone 1–6 roadmap and Version 1.0 acceptance criteria |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Technical decisions, security boundaries, and M3–M5 design proposals |
| [`docs/DEVELOPMENT_STATUS.md`](docs/DEVELOPMENT_STATUS.md) | Live session checkpoint, verification status, and manual test checklists |
| [`docs/PLATFORM-SETUP.md`](docs/PLATFORM-SETUP.md) | Operator guide for deploying the Cloudflare Worker + D1 + Google/Brevo edition |
| [`SECURITY.md`](SECURITY.md) | Threat model, canvas isolation, and vulnerability reporting |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Contribution workflow and manual testing requirements |

</details>

---

## Roadmap to 1.0

Development progresses in six structured milestones tracked right here in GitHub Issues:

| Milestone | Focus | Tracking | Status |
| :--- | :--- | :---: | :---: |
| **M1** | Core platform, Likha Web brand, Webflow-class editor stability, states, breakpoints, SEO/404, safe assets | [#1](https://github.com/GetLikha/Likha-Web/issues/1) | ![In progress](https://img.shields.io/badge/status-in%20progress-0038A8?style=flat-square) |
| **M2** | Global design tokens, reusable component sync, forms, navigation builder, CSS interactions | [#2](https://github.com/GetLikha/Likha-Web/issues/2) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |
| **M3** | Multi-user collaboration — roles, email invites, Durable Object live sync & presence | [#3](https://github.com/GetLikha/Likha-Web/issues/3) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |
| **M4** | Direct publishing to GitHub & Cloudflare Pages (zero manual ZIP uploads) | [#4](https://github.com/GetLikha/Likha-Web/issues/4) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |
| **M5** | Security hardening & Cloudflare free-tier usage guardrails (70 / 75 / 80% ceiling) | [#5](https://github.com/GetLikha/Likha-Web/issues/5) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |
| **M6** | Version 1.0 release gate — cross-browser/device matrix, accessibility, performance & production launch | [#6](https://github.com/GetLikha/Likha-Web/issues/6) | ![Planned](https://img.shields.io/badge/status-planned-566973?style=flat-square) |

---

## Credits & License

**Likha Web** is built by **[Likha](https://getlikha.com)** (initiated under Asensado) and is based on **[Silex](https://github.com/silexlabs/Silex)** by lexoyo and the Silex Labs foundation, powered by **[GrapesJS](https://grapesjs.com/)**.

This project is free software licensed under the **GNU Affero General Public License v3.0 only (`AGPL-3.0-only`)** — see [`LICENSE`](LICENSE) and [`THANKS.md`](THANKS.md). Upstream copyright notices, license terms, and commit history are preserved in full.
