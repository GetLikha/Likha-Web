# Contributing to Likha Web

Likha Web (formerly Silex Vibe) is Likha's `AGPL-3.0-only` fork of **Silex** and **GrapesJS**. Preserve upstream copyright notices and attribution. Keep changes incremental, focused, and compatible with the core GrapesJS engine.

## Core Stabilization Focus

We are currently in **Core Stabilization** (`stabilization/core-reset`; see [`devs/specs/ROADMAP.md`](devs/specs/ROADMAP.md) and [`devs/specs/DEVELOPMENT_STATUS.md`](devs/specs/DEVELOPMENT_STATUS.md)):
- **Reliability before features.** Prioritize core editor stability, styling, responsiveness, assets, static CMS, persistence, and standalone static export.
- **No new advanced platform features** (marketplaces, cloud publishing, collaboration, storefront, search, AI) until Phase 7 Core Beta exit criteria are met.
- **No paywalls, subscriptions, or paid infrastructure** without explicit maintainer approval.

## Development & Verification

Use **Node 24+** and `pnpm 10.34.4` (or `npm run` if `pnpm` is unavailable). Follow [`devs/guides/DEVELOPMENT.md`](devs/guides/DEVELOPMENT.md).

Run all automated gates before opening a PR:
```sh
npm run security:secrets && npm run typecheck && npm run lint && npm test -- --runInBand && npm run test:platform && npm run build
```

Classify every verification claim honestly using our 5-tier taxonomy (`Implemented`, `Automated-test verified`, `Manually verified`, `Browser verified`, `Production verified`) and record manual/browser checks in [`devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md`](devs/testing/CORE-FUNCTIONALITY-CHECKLIST.md). Never call automated checks a human or browser review.

Make small, conventional commits on focused branches. Never commit secrets, personal project files, runtime data, or generated build output. Never merge into `main` or deploy to production without explicit maintainer approval.

The [original Silex contributor policy](devs/upstream/CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md) remain relevant when submitting upstream. This fork does not imply upstream maintainer endorsement.
