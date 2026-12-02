# Playwright Real-Browser Testing Guide (`devs/testing/PLAYWRIGHT.md`)

Likha Web uses **Playwright** (`@playwright/test`) to verify real-browser behavior against the built static application (`dist/vibe/`) served by `scripts/serve-vibe.mjs`.

Unlike Jest (`jsdom`), Playwright exercises a real browser rendering engine, GrapesJS iframe canvas, CSS cascade, IndexedDB persistence, viewport resizing, and actual `.zip` / `.likha.json` downloads.

---

## 1. Prerequisites & Installation

Requires **Node.js 24+** and project dependencies installed (`pnpm install`).

Install the Chromium browser binary once:
```sh
npm run test:e2e:install
```
*(In CI on Ubuntu, run `pnpm exec playwright install --with-deps chromium`.)*

---

## 2. Running Tests Locally

Always build `dist/vibe/` before running Playwright if source files have changed:

```sh
npm run build
npm run test:e2e
```

Useful variants:
```sh
npm run test:e2e:headed                         # Watch tests in a visible Chromium window
npx playwright test e2e/core-editor.spec.ts     # Run a single spec file
npx playwright show-report                      # Inspect HTML report & failure traces
```

---

## 3. Configuration & Isolation

- **Config file:** [`playwright.config.ts`](../../playwright.config.ts)
- **Test directory:** [`e2e/`](../../e2e/)
- **Dedicated local server:** Automatically starts `PORT=6809 node scripts/serve-vibe.mjs` before tests and shuts it down afterward (`reuseExistingServer: !process.env.CI`).
- **Test isolation:** Every test runs in a fresh Playwright `BrowserContext` with an empty IndexedDB and `localStorage` — no shared state leaks between tests, and **no production accounts, databases, or project data** are ever touched.
- **Failure artifacts:** Screenshots (`only-on-failure`), videos (`retain-on-failure`), and Playwright traces (`on-first-retry`) are written to git-ignored `test-results/` and `playwright-report/`.

---

## 4. Browser Support

- **Active CI & local default:** **Chromium** (`Desktop Chrome` + mobile viewport emulation tests).
- **Planned expansion (Phase 7):** Firefox and WebKit (`Desktop Safari` / `iOS Safari`) once core smoke tests are stable across Phases 1–6.

---

## 5. CI Integration

[`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) installs Chromium (`pnpm exec playwright install --with-deps chromium`) and executes `pnpm test:e2e` after `pnpm build` on every push to `main`, `stabilization/**`, and `codex/**`, and on pull requests. On failure, `playwright-report/` and `test-results/` are uploaded as workflow artifacts for debugging.

---

## 6. Known Limitations

- Playwright runs against the **Local Edition** static server (`scripts/serve-vibe.mjs`, IndexedDB). It does not exercise live Cloudflare production workers, OAuth providers, or real iOS/Android touchscreen hardware.
- Automated Playwright tests establish **Browser verified** (Chromium) status for the exact scenarios tested, **not** full **Manually verified** cross-browser/real-device sign-off. Record manual checks separately in [`CORE-FUNCTIONALITY-CHECKLIST.md`](CORE-FUNCTIONALITY-CHECKLIST.md).
