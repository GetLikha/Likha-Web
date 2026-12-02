<div align="center">

<img src="logos/likha-mark.svg" alt="Likha Web" width="52" height="52" />

# Likha Web

### Open-source visual website builder. Built for reliability and ownership.

*A lightweight, mobile-first visual website builder based on **[Silex](https://github.com/silexlabs/Silex)** and **[GrapesJS](https://grapesjs.com/)**, part of the **[Likha](https://getlikha.com)** ecosystem.*

<p>
  <a href="devs/specs/DEVELOPMENT_STATUS.md"><img src="https://img.shields.io/badge/stage-Core%20Stabilization%20(Phase%200)-0038A8?style=flat-square" alt="Stage: Core Stabilization (Phase 0)" height="20" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-6a8f76?style=flat-square" alt="License: AGPL-3.0-only" height="20" /></a>
  <a href="https://github.com/silexlabs/Silex"><img src="https://img.shields.io/badge/based%20on-Silex%20%26%20GrapesJS-566973?style=flat-square" alt="Based on Silex & GrapesJS" height="20" /></a>
</p>

<p>
  <a href="#current-status">Status</a> ·
  <a href="#core-focus">Core Focus</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#credits--license">License</a>
</p>

</div>

---

## Current Status

> [!IMPORTANT]
> **Core Stabilization Reset (`stabilization/core-reset`):** Likha Web is deliberately pausing rapid platform feature expansion to stabilize, verify, and harden the core visual website editor over a realistic 6–12+ month roadmap.
>
> **Reliability before features. Compatibility before customization. Documentation before assumptions. Testing before releases.**

- **What runs today (Local Edition):** A browser-local visual website editor backed by IndexedDB, exporting standalone static HTML/CSS `.zip` archives and editable `.likha.json` backups.
- **Verification honesty:** Core editor modules and automated suites pass in CI (`Automated-test verified`), but comprehensive **manual**, **cross-browser**, **real-device**, and **production** verification is still underway. See the single source of truth in [`devs/specs/DEVELOPMENT_STATUS.md`](devs/specs/DEVELOPMENT_STATUS.md) and [`devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`](devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md).
- **Frozen / postponed platform features:** Cloud workspaces, multi-user collaboration, organizations, direct cloud publishing, plugin/template marketplaces, storefront, search, and experimental AI/importer connectors are preserved in source but **frozen** until the core editor passes Phase 7 Beta hardening.

---

## Core Focus

Likha Web prioritizes a dependable, portable visual website builder with zero vendor lock-in:

- **Predictable visual editing** — Drag-and-drop, nested element hierarchy, undo/redo, clipboard operations, keyboard shortcuts, context menus, and progressive disclosure across Simple, Guided, and Advanced modes.
- **Clean CSS & responsive design** — Layout, Flexbox, CSS Grid, typography, spacing, borders, backgrounds, transforms, CSS variables, Custom CSS, interactive `:hover`/`:focus`/`:active` states, and mobile-first responsive breakpoints.
- **Multi-page sites, assets & basic static CMS** — Multiple pages with SEO metadata and `404.html`, reusable components and shared headers/footers, local asset management, and a simple build-time static CMS for collections and detail pages.
- **Data safety & portability** — Autosaving, version history, conflict detection, portable project backups, and standalone static `.zip` exports that work independently of Likha Web.
- **Security by architecture** — Script-disabled editor canvas (`sandbox="allow-same-origin"` without `allow-scripts`), opaque preview sandbox, and strict import/CSS/HTML validation.

---

## Quick Start

Requires **Node.js 24+** (tested on Node 24 and 26). `pnpm` (`10.34.4`) is the pinned package manager; `npm run` also works for all scripts.

```sh
git clone https://github.com/GetLikha/Likha-Web.git
cd Likha-Web
pnpm install --filter @asensado/silex-vibe --frozen-lockfile
npm run build && npm start
```

Open:
- **[http://127.0.0.1:6805](http://127.0.0.1:6805)** — Landing page
- **[http://127.0.0.1:6805/dashboard](http://127.0.0.1:6805/dashboard)** — Local site dashboard
- **[http://127.0.0.1:6805/editor](http://127.0.0.1:6805/editor)** — Visual website editor

<details>
<summary><strong>Verification & developer commands</strong></summary>

```sh
npm run security:secrets    # Scan source for credential patterns
npm run typecheck           # Type-check browser editor + Worker
npm run lint                # i18n sync check + strict ESLint
npm test -- --runInBand     # Jest unit & DOM test suite
npm run test:platform       # Local workerd + D1 integration suite
npm run build               # Production browser bundle -> dist/vibe/
npm run build:platform      # Cloudflare Worker dry-run bundle (never deploys)
npm run benchmark:bundles   # Measure initial JS/CSS bytes per route
```

See [`devs/specs/DEVELOPMENT_STATUS.md`](devs/specs/DEVELOPMENT_STATUS.md) for current automated pass counts and manual verification status.

</details>

---

## Architecture

Likha Web builds a modular TypeScript browser application (`editor/vibe/`) over the retained **GrapesJS (`0.23.9`)** engine and selected **Silex V3** plugins (`blocks`, `body-remap`, `css-props`, `semantic`).

```mermaid
flowchart LR
  U["Browser Editor (editor/vibe/)"] -->|"Local Edition (Active Focus)"| IDB[("IndexedDB\nProjects & Snapshots")]
  U -->|"Export"| ZIP["Standalone Static Site (.zip)\nHTML · CSS · assets/ · _headers"]
  U -->|"Backup"| BAK["Editable Project (.likha.json)"]
  U -.->|"Cloud Platform (Frozen until Phase 9)"| W["Cloudflare Worker + D1 (server/vibe/)"]
```

---

## Documentation

| Document | Purpose |
| :--- | :--- |
| [`devs/specs/DEVELOPMENT_STATUS.md`](devs/specs/DEVELOPMENT_STATUS.md) | **Single source of truth** for current verification status and active phase |
| [`devs/specs/ROADMAP.md`](devs/specs/ROADMAP.md) | Long-term 6–12+ month roadmap (Phases 0–9) and exit criteria |
| [`devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`](devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md) | Structured core testing matrix and 5 realistic test projects |
| [`devs/audits/REPOSITORY-AND-ARCHITECTURE-AUDIT.md`](devs/audits/REPOSITORY-AND-ARCHITECTURE-AUDIT.md) | Codebase audit, feature inventory, known bugs, and technical debt |
| [`devs/audits/DOCUMENTATION-AUDIT.md`](devs/audits/DOCUMENTATION-AUDIT.md) | Repository-wide audit of all 46 documentation files |
| [`devs/architecture/PROJECT-FORMAT-TDR.md`](devs/architecture/PROJECT-FORMAT-TDR.md) | Technical Decision Record comparing project serialization formats |
| [`devs/architecture/EXTENSION-ECOSYSTEM-RESEARCH.md`](devs/architecture/EXTENSION-ECOSYSTEM-RESEARCH.md) | Future community extension research (GrapesJS, Silex, JS/TS, 11ty, Java, Security) |
| [`devs/ARCHITECTURE.md`](devs/ARCHITECTURE.md) | System architecture, data flows, and security boundaries |
| [`devs/MAINTENANCE.md`](devs/MAINTENANCE.md) | Operations, patching, D1 migrations, and rollback runbook |
| [`devs/guides/DEVELOPMENT.md`](devs/guides/DEVELOPMENT.md) | Local development setup, source map, and troubleshooting |
| [`devs/guides/DEPLOYMENT.md`](devs/guides/DEPLOYMENT.md) | Static hosting and Cloudflare deployment reference |
| [`AGENTS.md`](AGENTS.md) & [`devs/AGENT.md`](devs/AGENT.md) | AI agent governance and strict engineering invariants |
| [`SECURITY.md`](SECURITY.md) | Security boundaries and vulnerability reporting |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Contribution guidelines and verification standards |

---

## Roadmap

Development follows ten deliberate phases tracked in [`devs/specs/ROADMAP.md`](devs/specs/ROADMAP.md):

| Phase | Focus | Estimated Duration | Status |
| :--- | :--- | :---: | :--- |
| **Phase 0** | Stabilization, audits, documentation reset & planning | 1–2 weeks | In progress |
| **Phase 1** | Editor fundamentals & platform feature freeze/isolation | 4–8 weeks | Planned |
| **Phase 2** | Styling, Flexbox/Grid & mobile-first responsive design | 4–8 weeks | Planned |
| **Phase 3** | Asset management & CSS transitions/animations | 3–6 weeks | Planned |
| **Phase 4** | Multi-page navigation, reusable components & static CMS | 4–8 weeks | Planned |
| **Phase 5** | Persistence, project format compatibility & version history | 4–8 weeks | Planned |
| **Phase 6** | Static website generation & standalone export verification | 3–6 weeks | Planned |
| **Phase 7** | Core beta, cross-browser/device QA & hardening | 6–10 weeks | Planned |
| **Phase 8** | Community extension ecosystem | Post-Core Beta | Research only |
| **Phase 9** | Advanced platform capabilities (cloud, collab, publishing, marketplaces) | Long-term | Frozen |

---

## Credits & License

**Likha Web** is developed by **[Likha](https://getlikha.com)** (initiated under Asensado) and is based on **[Silex](https://github.com/silexlabs/Silex)** by Alex Hoyau (lexoyo) and the Silex Labs foundation, powered by **[GrapesJS](https://grapesjs.com/)**.

Licensed under the **GNU Affero General Public License v3.0 only (`AGPL-3.0-only`)** — see [`LICENSE`](LICENSE) and [`THANKS.md`](THANKS.md). Upstream copyright notices, license terms, and provenance are preserved in full.
