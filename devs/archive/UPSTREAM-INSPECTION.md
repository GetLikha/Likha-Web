# Initial upstream inspection

Inspected 2026-11-29. Source: https://github.com/silexlabs/Silex, commit `b159d24303b64923157ec77eaf68122a29e4ed46`. A shallow copy of that upstream commit is the parent of this repository's foundation branch. It preserves commit provenance, not the entire historical repository. The AGPLv3-only LICENSE was kept byte-for-byte.

## Retain

The engine already supports nested WYSIWYG components, styles, pages, device breakpoints, undo/redo, symbols, class selectors and assets. Silex adds CSS properties, semantic elements, internal links, publication transformations, CMS bindings, storage connectors and i18n. Its webpack aliases compile first-party plugin source directly. Keep that investment. The new Vibe UI reuses the engine and selected existing plugins, without replacing them with a synthetic canvas.

## Baseline actually measured

Node 24.22.3 and pnpm 10.34.4, app-only frozen-lockfile installation. Original tests: **23 suites, 151 tests passed**. Original production client compilation passed with webpack asset-size warnings: main JS about **1.82 MiB** and entry JS/CSS about **1.93 MiB** uncompressed. Server compilation and public asset copying produced their expected output. `pnpm audit --prod --json` reported zero known advisories for 461 production dependencies at that point. Reports are in `docs/benchmarks/`.

The root `run-s` build prints little output in this environment, so client and server were also invoked directly and generated artifacts inspected. No Lighthouse, memory, interaction latency, ThinkPad hardware, real mobile hardware or cross-browser performance measurement has been completed. Dependency advisory absence is not a source security audit.

## Source-review findings

- Express/filesystem-based server code is incompatible with a direct Workers lift-and-shift. Connector sessions are not a ready-made multi-tenant ownership model.
- The upstream `.env.default` contains a placeholder session secret and large 100 MB request-body limits. Do not expose the legacy API as the hosted beta.
- `editor/grapesjs/storage.ts` catches save failures and can signal the wrong storage event; its queued promise handling deserves dedicated regression work before adapting it to hosted project storage. Vibe uses a separate transactional local adapter.
- Custom project HTML and component scripts must not execute in a privileged account origin. This is a release gate, not a visual enhancement.
- Upstream includes optional AI/MCP tooling. Vibe's browser entry point excludes it. Retained archival source is not an enabled product feature.
- Retained CSS transform-origin parsing referred to a nonexistent separator field in GrapesJS's callback type. The Vibe integration uses CSS whitespace, with existing property tests retained.
- The original filesystem writer does not create nested parent directories in its general write operation. Tracked upstream as [#1970](https://github.com/silexlabs/Silex/issues/1970). The legacy connector is not enabled in Vibe; fix and regression-test it before adopting filesystem publishing.

Reviewed current upstream issues through the GitHub connector, including [#1968 canceled CMS fields](https://github.com/silexlabs/Silex/issues/1968), [#1689 missing index homepage](https://github.com/silexlabs/Silex/issues/1689), [#1964 320px preview](https://github.com/silexlabs/Silex/issues/1964), [#1748 font infrastructure/privacy](https://github.com/silexlabs/Silex/issues/1748), and [#1940 quoted CMS values](https://github.com/silexlabs/Silex/issues/1940). These are research inputs; do not claim all are fixed. Vibe explicitly names the first export `index.html`, offers 320px preview, and uses system fonts.

## Capability comparison

References: [Silex documentation](https://docs.silex.me/), [Webflow features](https://webflow.com/feature/design), [Wix Editor guide](https://support.wix.com/en/article/wix-editor-getting-started-with-the-wix-editor). Official pages were consulted; this is an implementation-priority comparison, not a claim of parity.

| Area | Existing Silex/GrapesJS | Vibe priority relative to Webflow/Wix |
| --- | --- | --- |
| Visual structure and CSS | Strong base, plugins and selectors | Keep engine; make hierarchy, insertion and styles easier to discover |
| Ready-made sections/templates | Blocks exist | Add curated responsive sections and beginner guidance incrementally |
| Responsive design | Breakpoints and viewport previews | Add touch alternatives, small-screen editor panels and inherited-style clarity |
| Reuse | Symbols, CSS variables and classes | Expose reusable components and eventually properties/variants |
| CMS | Existing external GraphQL/SSG integrations | Preserve source; native hosted collections are later work |
| Accounts/private workspaces | Connector-oriented | Build explicit tenant ownership, invites, recovery and administrator authorization |
| Publishing | Existing connector transformations | Adapt portable generation; build scoped GitHub/Cloudflare integrations |
| Motion/collaboration | Partial capabilities, substantial product work | Defer until core editing, saving and security are verified |

Separate guided/advanced data formats would create data-loss and migration risks. Progressive disclosure is the initial implementation decision.
