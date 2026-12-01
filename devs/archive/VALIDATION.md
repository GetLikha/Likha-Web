# Validation record

Work date: 2026-11-29. This is a development record, not production certification.

## Upstream baseline

- Pinned source: `b159d24303b64923157ec77eaf68122a29e4ed46`.
- Node 24.22.3 / pnpm 10.34.4; app-only frozen-lockfile installation.
- 23 Jest suites and 151 tests passed before Vibe integration.
- Direct production client build passed, with asset-size warnings. Server compilation generated expected JavaScript output. Public assets copied.
- Production dependency audit initially reported zero known advisories. This does not establish source-code safety.
- Generated bundle byte/gzip sizes and build/test/audit output are preserved under `docs/benchmarks`.

## Vibe automated checks

Foundation automated checks: **28 suites, 180 tests passed**; Vibe typecheck, full app lint, production build, secret-signature check and whitespace validation passed. The production dependency audit reports zero known advisories for 463 dependencies after updating DOMPurify to 3.5.0 and fflate to 0.8.3. Webpack retains two size-budget warnings for the full editor engine. Reports are in `docs/benchmarks/vibe-*`. Coverage added for:

- Versioned editable-project round trips, unknown versions, empty/oversized/deep projects and unsafe prototype keys.
- Executable HTML, component scripts, unsafe URLs, custom headers, embedded SVG, event handlers and `srcdoc`/`srcset` rejection.
- Escaped titles/style delimiters and safe first-page filenames.
- Real GrapesJS nested components, styles, responsive CSS, multiple pages and linked-symbol serialization.
- IndexedDB immutable revisions, atomic conflicting writes across independent store connections, stale-delete rejection and recovery pruning.

These are automated checks, not a human's manual tests. Browser validation found and corrected a head-record compatibility failure and raw template CSS loading failure that isolated tests initially missed.

## Observed browser checks

Using the app's browser automation against the local static server:

- App loaded the real GrapesJS canvas and responsive starter. Mouse dragging inserted a heading, including after switching to another page, using the retained GrapesJS sorter path. Tap/click and keyboard alternatives remain available.
- Save completed with the explicit “Saved in this browser” status after the integration fix.
- Inserting a heading worked. Undo removed it and redo restored it.
- Double-click enabled content editing; replacing a heading and saving worked.
- Added a Contact page and switched to it; the page list showed `index.html` for the first page and a separate filename for Contact.
- Isolated preview included the inserted heading. The editor frame's actual `sandbox` attribute was `allow-same-origin` without `allow-scripts`.
- Editable JSON download was received and its actual file inspected.
- A website ZIP was received and opened: two HTML pages, matching responsive CSS and edited heading, editable JSON and README were confirmed. The expanded CMS archive path is verified by an automated end-to-end engine/export/unzip test: included article HTML, shared header/footer, responsive CSS, local PNG extraction, and drafts confined to the editable backup. A later browser CMS download attempt was interrupted by the browser runner; it is not reported as a received CMS archive.
- At a 390×844 viewport, the body scroll width was 390px. Properties and insert panels switched independently, the element search filtered to Hero, tap insertion added the hero and closed the mobile panel, and saving completed.
- Temporary browser viewport override was reset after testing.
- The separate homepage loaded without editor-engine scripts, and its Open builder link opened `/editor`. Its body also fit a 390px viewport (375px content width plus scrollbar).
- Created an Articles collection, entered and included a real article, inserted a bound list and followed its preview link to the generated detail page. The detail preview contained one shared header and footer.
- Edited the header brand to Asensado Studio on the home page, switched to the CMS detail page and observed the updated brand there with a saved status. Updated CMS content after adding a designed heading; both the new article text and that heading remained on the detail page.
- CMS collection metadata and drafts, shared-symbol round trips, generated-page updates and rejection-before-mutation checks are covered by the expanded automated suite.

Browser automation is not equivalent to real touchscreen, cross-browser or human acceptance testing. No claims of iOS Safari, Firefox, Edge, pinch-to-zoom or native touchscreen drag success are made without further evidence. Touch insertion is a working alternative, not verified native touch dragging.

## Remaining acceptance tests

1. Desktop: drag a section into a container, nest/reorder layers, resize an element and both panels; verify exported output matches styles and breakpoints.
2. Phone/tablet hardware: insert, select, edit text, open properties, rearrange with Move up/down, save, import and export; ensure no hidden controls or overlap. Test 320px reflow plus portrait/landscape.
3. Create a linked component, insert two instances, edit one, reopen the project and verify relationships remain. Try changing pages with no selection.
4. Import a raster image and set alt text; inspect independent ZIP output offline. Try wrong MIME, invalid image, large file and oversized dimensions.
5. Open the same project in two tabs, modify both, confirm the stale tab reports conflict and can export its draft. Test storage denial/full quota, abrupt close, disconnected network, and restoring older snapshots.
6. Invalid input: empty name, whitespace, zero CSS value, negative value, nonnumeric text in numeric settings, very large dimension, malicious/invalid JSON and unknown schema. Keep originals and verify rejection does not replace the active project.
7. Keyboard-only navigation, focus visibility, screen-reader labels, zoom/reflow and contrast. Upstream property-control accessibility still needs a dedicated audit.
8. Verify ZIP includes all page files, matching CSS, local images and editable data; open the exported static site without Silex Vibe.

## Unavailable or unimplemented

No authenticated GitHub fork push, GitHub-hosted CI run, provider deployment, Brevo delivery, Google OAuth, invite enforcement, tenant/admin authorization, cloud saving, R2/D1 provisioning or direct publishing has been tested. Those features do not exist in this release. No infrastructure or account usage statistics are fabricated.

No Lighthouse 95 claim, hardware memory/latency benchmark, independent penetration test or stable-release claim is made.

## Compiled entry budgets

The final entry measurements are 3,006 bytes of initial homepage JavaScript and 11,791 bytes of homepage JS + CSS; the editor loads 1,271,561 bytes of initial JS and 1,342,867 bytes of initial JS + CSS. `pnpm benchmark:bundles` records exact byte/gzip figures and enforces initial-JS development ceilings of 20 KiB for the homepage and 1,450 KiB for the editor. These are asset-size budgets, not runtime speed or Lighthouse measurements. Upstream and Vibe retain different feature sets; do not infer equivalent-feature performance improvements from the bundle totals.

## Designer/sidebar refinement — latest update

The current update passes **30 suites and 187 automated checks**, full app lint and the production build/typecheck. Icon coverage checks all thirteen legacy Font Awesome class names referenced by the installed engine, validates the original inline SVGs, and exercises dynamic eye-icon replacement. UI checks cover keyboard tab/rail navigation, property filtering and restoration, unchanged project serialization during control regrouping, and real responsive CSS edits through the moved spacing model. The compiled HTML has unique IDs and valid ARIA target references. The local editor returns HTTP 200. Reports are in `docs/benchmarks/designer-*`; current asset sizes are in `vibe-bundle.json`.

The latest sidebars received an agent-driven desktop browser check on 2026-11-29. Selecting a canvas heading, switching between Style and Settings, opening Navigator and CMS, and opening an existing CMS entry worked. That check caught duplicate class controls and incorrect canvas positioning; the final build mounts class controls once and uses GrapesJS's viewport fitting API. Desktop uses base styles rather than an unintended 1280px override. Actual homepage, designer and CMS captures are in [screenshots](screenshots/README.md). These observations are automation, not human acceptance or physical-device testing.

The fork owner explicitly authorized publishing without waiting for manual review. Source is published to the verified Asensado/Silex-Vibe fork, preserving the Silex upstream history. No cloud deployment or upstream PR is claimed. No dependencies were added or CSP protections relaxed for these UI fixes. The GitHub Actions result is tracked on the repository's Actions page separately from the local check results.
