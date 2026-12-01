# Development

## Local setup (Linux / macOS / Windows)

Install Git and **Node.js 24+** (tested on Node 24 and 26). `pnpm` `10.34.4` is the pinned package manager; if `pnpm` is not on your `PATH`, all Likha Web scripts also run via `npm run <script>`.

```sh
node --version
pnpm install --filter @asensado/silex-vibe --frozen-lockfile
npm run security:secrets
npm run typecheck
npm run lint
npm test -- --runInBand
npm run test:platform
npm run build
```

For local Cloud Edition development (Cloudflare Worker + local D1), copy [`platform.env.example`](../../platform.env.example) to `.dev.vars` and run `npm run dev:platform`. See [`PLATFORM-SETUP.md`](PLATFORM-SETUP.md) and [`MAINTENANCE.md`](../MAINTENANCE.md) for details.
pnpm lint
pnpm test --runInBand
pnpm test:platform
pnpm build
pnpm benchmark:bundles
pnpm start
```

Default homepage: http://127.0.0.1:6805. Dashboard: http://127.0.0.1:6805/dashboard. Editor: http://127.0.0.1:6805/editor. `PORT=6806 pnpm start` changes the local port. Stop the process with Ctrl+C. After changing source, rebuild and reload. Node's static server sends development cache-control and production-style security headers.

`pnpm build` typechecks the Vibe and Worker dependency graphs, compiles its static client and copies Cloudflare Pages `_headers`. Output: `dist/vibe/`. ZIP generation is lazy-loaded. No framework, paid API, authentication provider or environment secret is needed for local editing.

`pnpm build:upstream`, `pnpm build:client`, `pnpm build:server`, `pnpm build:public`, `pnpm start:upstream` retain upstream build/reference paths. They are not Vibe cloud deployment commands. Legacy desktop setup requires separate OS dependencies; it is not part of this foundation.

For the optional same-origin Worker/D1 edition, use [platform setup](PLATFORM-SETUP.md). `pnpm test:platform` runs an isolated local workerd/D1 integration suite with mocked provider HTTP; `pnpm build:platform` checks the Worker bundle without deployment.

## Source map

- `editor/vibe/dashboard*`, `signin*`, `admin*`: workspace, authentication and administration screens.
- `editor/vibe/platform-client.ts`: explicit local/cloud selection and authenticated project adapter.
- `editor/vibe/ui/command-palette.ts`: keyboard/touch command search.
- `server/vibe/`: Worker authentication, ownership, versioned cloud persistence and migrations.
- `editor/vibe/index.ts`: shell, engine initialization, interactions and save coordination.
- `editor/vibe/project-store.ts`: IndexedDB transactions and revision conflicts.
- `editor/vibe/project-format.ts`: versioning, validation and HTML output.
- `editor/vibe/cms-data.ts`, `cms.ts`: validated local collections and static detail/list generation.
- `editor/vibe/shared-layout.ts`: shared header/footer symbols across pages.
- `editor/vibe/home.ejs`, `home.scss`: standalone lightweight homepage.
- `editor/vibe/templates.ts`: original portable starter sections.
- `editor/vibe/styles.scss`, `index.ejs`: responsive UI, theme and semantic controls.
- `editor/grapesjs/`: retained Silex plugins and integrations.
- `webpack.vibe.config.js`: Vibe build; upstream webpack configuration remains separate.
- `scripts/build-vibe.mjs`, `serve-vibe.mjs`: local build/serve entry points.

Tests include serialization, unsafe imports, real GrapesJS model round-trips, linked symbols, atomic stale-write rejection, stale-delete protection and bounded recovery snapshots. Browser checks and human review remain separate evidence.

## Upstream synchronization

```sh
git remote add upstream https://github.com/silexlabs/Silex.git # only if absent
git fetch --unshallow upstream # when using the initial shallow checkout
git fetch upstream main
```

Inspect upstream changes on an isolated branch before merging. Keep AGPL notices, plugin APIs and editable-data compatibility. Never push directly to the original Silex repository; its contribution policies apply to upstream submissions.

## Troubleshooting

- Unsupported Node: use Node 24; do not downgrade package requirements to bypass build errors.
- Frozen lockfile error: verify pnpm 10.34.4; dependency changes must update and review `pnpm-lock.yaml`.
- Native canvas/parcel build-script notices: those optional scripts were not needed for the tested browser build/unit suite. Do not enable arbitrary lifecycle scripts indiscriminately.
- `EADDRINUSE`: stop the previous local server or use another port. `EPERM` may mean the execution sandbox needs local-network approval.
- Blank editor: inspect console errors and CSP violations; confirm built JS/CSS requests return 200. Do not relax `allow-scripts` to hide frame failures.
- Storage unavailable/full: export open edits immediately, free device space, or use a normal browser profile. Do not clear storage as the first troubleshooting step.
- Conflict: export the current unsaved draft, reopen the latest saved project, then reconcile deliberately. Conflicts never auto-overwrite.
- Broken external image: check its remote URL. Prefer local raster imports for fully portable output.
- Forms do not send mail: static export has no submission backend; configure and document one before publishing a form.

`pnpm benchmark:bundles` records initial entry JS/CSS bytes and gzip sizes after building. It checks asset budgets, not runtime or mobile performance. The development execution used port 6806 for the current browser checks; browser-local data is origin-specific and does not move between ports automatically.
