# Changelog

## Unreleased

- Added **Client-Side Site Search** (`GetLikha/likha-plugin-search` v0.1.0): generates a static `assets/search-index.json` + zero-dependency `assets/likha-search.js` indexing pages, sections, `#hashtags`, CMS articles, Storefront products, and contact details with instant anchor jump highlights ($0 backend).
- Added **Zero-Backend Storefront & Payment Links** (`GetLikha/likha-plugin-store` v0.1.0): in-editor Store / Menu manager with region-aware currency detection (`USD` fallback), Cafe/Menu & Retail presets, Stripe Payment Links, PayMongo Links, PayPal multi-item cart upload, Shopify Cart Permalinks, WhatsApp/Email order requests, and optional `localStorage` cart drawer.
- Redesigned `/plugins` as an opt-in Plugin Marketplace: plugins are not installed or enabled by default, check live GitHub releases for one-click updates, support search & category filtering (community-registry ready), and open per-card Settings modals with setup tools and GitHub version history.

## 0.2.0-alpha.1 — workspace and platform foundation — 2026-11-29

- Added a responsive site dashboard with four original starters, search/sort, rename/duplicate, project imports and version-history restore/download actions.
- Added Ctrl+K/Cmd+K command search for sites, pages, tools, viewports, native style properties, backups, history and existing editor actions; works from the canvas.
- Added a same-origin Cloudflare Worker/D1 platform, private cloud project adapter and sign-in/account screens while keeping static Pages/browser-local mode available.
- Added passwordless email challenges through Brevo, optional Google OpenID Connect with PKCE/state/nonce and signed-token verification, explicit account linking, revocable sessions and backend invitation enforcement.
- Added administrator account controls, bounded beta invitations, application storage usage and expired-record cleanup.
- Added atomic expected-revision cloud writes, chunked Unicode-safe snapshots, ten retained cloud versions and restore-as-a-new-version behavior. Static/local mode keeps twenty versions and its 8 MiB limit.
- Introduced conservative free-tier application caps: twenty accounts, three sites/account by default, 512 KiB/cloud site, 64 MiB snapshot budget, 500 global saves/day and fifty email challenges/day. These are app budgets, not provider quota readings or billing guarantees.
- Website upload ZIPs now exclude private editable project JSON and CMS drafts; editable backups are downloaded separately. Exported sites include a script-disabled CSP header configuration.
- Added strict Worker typechecking and local workerd/D1 integration checks with mocked email/Google HTTP; no provider-account access or real email/OAuth verification is claimed.

Drive storage, live collaboration, publishing integrations, organizations, advanced feature parity and broader device verification remain in development.


## 0.1.0-alpha.2 — Cloudflare editor routing fix — 2026-11-29

- Removed the /editor-to-/editor.html rewrite, which conflicts with Cloudflare Pages HTML canonicalization and causes a redirect loop. Pages now serves the editor through its native extensionless route.
- Updated interface version and corresponding-source links for the replacement package.

## 0.1.0-alpha.1 — local edition public preview — 2026-11-29

- Added direct links to the corresponding Vibe release source from the homepage and editor, preserving upstream attribution.
- Marked the package and interface with the alpha version.
- Isolated retained filesystem tests in a unique temporary directory and awaited initialization before cleanup, removing a repeat-run race.

- Reorganized the designer into a persistent vertical tool rail and a separate content panel, with keyboard navigation and a current-page selector.
- Split the inspector into working Style and Settings tabs; grouped native controls into Layout, Spacing, Size, Typography, Appearance and advanced positioning/effects.
- Added property and layer search without rewriting saved project styles.
- Replaced missing Font Awesome glyphs and toolbar/block/homepage symbols with original local SVGs; disabled the engine's blocked CDN icon stylesheet.
- Created the Asensado/Silex-Vibe fork, configured origin, and established the first two milestones and the designer review issue. Published the local foundation and documented its actual release boundaries.

- Fixed canvas Fit positioning after resizing, kept desktop styles at the base breakpoint, and mounted class controls once.
- Added current homepage, designer and CMS screenshots to the README.

## 0.1.0 — development foundation — 2026-11-29

- Imported upstream Silex commit b159d24303b64923157ec77eaf68122a29e4ed46, preserving its AGPLv3 license and notices.
- Added a separate TypeScript browser entry point and responsive editor shell over the retained GrapesJS engine and selected Silex plugins.
- Added a separate homepage and two working starter entry points, with a more neutral blue-accented editor design.
- Added shared site-wide header/footer symbols and a simple local CMS with collections, drafts, linked lists and generated static detail pages.
- Added versioned editable projects, static ZIP export, local images, multipage controls, linked components, viewports, light/dark themes and progressive control disclosure.
- Added transactional IndexedDB saves with stale-write protection, bounded recovery history and explicit error feedback.
- Added script-disabled canvas and preview boundaries, DOMPurify import checks and executable-project rejection.
- Removed embedded upstream font API test credentials and added a bounded source secret-signature check.
- Fixed retained transform-origin parsing to use CSS whitespace rather than a nonexistent callback separator.
- Established upstream build/test/audit and bundle-size records, initial regression coverage and development/deployment/security documentation.

This is not a stable public or hosted beta release. Authentication, direct publishing and operational administration remain on the roadmap.
