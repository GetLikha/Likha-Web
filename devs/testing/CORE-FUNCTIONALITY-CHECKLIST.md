# Core Functionality Testing Checklist

**Purpose:** Structured verification matrix for Likha Web's core visual website builder (Phases 1–7).  
**Rule:** Never mark a test `Passed` simply because code exists or automated unit tests pass. Record actual observed results honestly.

## Allowed Test Statuses

- `Not tested` — Not yet executed against a running build.
- `Passed` — Executed end-to-end and matched expected result.
- `Failed` — Did not match expected result; link a GitHub issue.
- `Blocked` — Cannot be executed due to a prerequisite bug or missing capability.
- `Needs investigation` — Inconsistent or unclear behavior requiring deeper analysis.

## Test Execution Types

- **Auto (Unit/DOM):** Covered by Jest (`jsdom`) / Miniflare.
- **Auto (Playwright):** Covered by real-browser Chromium Playwright tests (`e2e/core-editor.spec.ts`; see [`PLAYWRIGHT.md`](PLAYWRIGHT.md)).
- **Manual:** Requires real human interaction across desktop and mobile browsers (Chromium, Firefox, Safari/WebKit, iOS/Android).

> **Note on Playwright vs. Manual status:** Tests passing in Playwright Chromium are recorded with `Passed` + explicit note `Browser verified (Playwright Chromium); manual cross-browser QA still pending` so automated Chromium coverage is never confused with full manual multi-browser/device sign-off.

---

## A. Project Creation & Editor Fundamentals

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-A01` | Create new blank project | Auto + Manual | App running at `/dashboard` | Click **New site**, pick Blank starter, enter name, confirm | New project opens in `/editor` with empty canvas and saved entry in dashboard | Created blank project from `/dashboard`, navigated to `/editor?project=...` with default page | Passed | Browser verified (Playwright Chromium, `e2e/core-editor.spec.ts` Test B); manual multi-browser QA pending | `#36` |
| `CORE-A02` | Open existing project | Auto + Manual | Saved project in IndexedDB | Click project card in `/dashboard` | Editor loads exact pages, styles, assets, and settings of that project | — | Not tested | — | — |
| `CORE-A03` | Rename project | Auto + Manual | Saved project in dashboard | Rename project via dashboard action and reload page | New name persists across reload and in exported filename | — | Not tested | — | — |
| `CORE-A04` | Manual save & reopen | Auto + Manual | Open project with edits | Edit text/style, click **Save**, close tab, reopen project | All edits persist identically; save indicator reflects saved state | Inserted Hero block, saved, hard-reloaded browser; elements persisted identically | Passed | Browser verified (Playwright Chromium, `e2e/core-editor.spec.ts` Test D); manual multi-browser QA pending | `#36` |
| `CORE-A05` | Handle invalid/corrupted project data | Auto + Manual | Malformed JSON / wrong schema version | Attempt to import corrupted JSON, oversized file (>8 MiB), or unknown version | Clear error message shown; currently open project is NOT overwritten or corrupted | — | Not tested | Automated unit checks exist in `project-format.test.ts`; manual browser UX untested | — |
| `CORE-A06` | Undo & Redo | Auto + Manual | Open project | Insert element, edit text, change style, delete element; press `Ctrl/Cmd+Z` 4x then `Ctrl/Cmd+Shift+Z` 4x | Each operation reverses and reapplies cleanly without orphan styles or broken tree | Undo after delete restored deleted heading in Chromium (`Test C`); multi-step redo still needs manual QA | Passed | Browser verified partial (Playwright Chromium, `e2e/core-editor.spec.ts` Test C); full manual undo/redo QA pending | `#36` |
| `CORE-A07` | Copy, Cut, Paste, Duplicate | Auto + Manual | Selected element on canvas | Run Copy, Paste, Cut, Paste, and Duplicate via keyboard and context menu | Cloned/moved element retains content, classes, and styles with valid unique IDs | Duplicate & Delete verified in Chromium (`Test C`); Copy/Cut/Paste still need manual QA | Needs investigation | Duplicate verified in Playwright Chromium; Copy/Cut/Paste not yet tested in real browser | `#36` |
| `CORE-A08` | Select & edit nested elements | Manual | Section → Container → Heading | Click deeply nested element on canvas and via Navigator; double-click to edit text | Selection outline snaps accurately; text edits save without breaking parent layout | — | Not tested | — | — |
| `CORE-A09` | Drag-and-drop & reordering | Manual | Multiple sections and blocks | Drag new block from panel into nested container; reorder existing siblings via canvas & Navigator | Insertion indicator is accurate; element lands in target parent without jumping | — | Not tested | — | — |
| `CORE-A10` | Keyboard shortcuts & Command Palette | Auto + Manual | Focus inside canvas iframe AND outside | Press `Ctrl/Cmd+K`, `Esc` (select parent), `Delete`/`Backspace`, `Ctrl/Cmd+S` | All shortcuts work consistently whether focus is in shell or inside canvas iframe | — | Not tested | — | — |
| `CORE-A11` | Context menus | Manual | Element selected on canvas | Right-click element; test Duplicate, Wrap in container, Move up/down, Delete | Context menu stays inside viewport; every action works and is undoable | — | Not tested | — | — |
| `CORE-A12` | Editor panels, toolbars & selection handles | Manual | Desktop & tablet viewports | Toggle left/right panels, resize/collapse, inspect selection outlines and handles | Canvas recenters cleanly without clipping or misaligned selection boxes | Startup & all core sidebar tabs (`layers`, `pages`, `components`, `assets`, `cms`, `site`) + `sandbox="allow-same-origin"` verified in Chromium (`Test A`) | Passed | Browser verified (Playwright Chromium, `Test A`); manual resize/tablet QA pending | `#36` |
| `CORE-A13` | Large project stability | Manual | Project with 10+ pages & 500+ nodes | Switch pages, scroll Navigator, edit styles, save, reload | Editor remains responsive; no frozen UI, lost edits, or memory leaks | — | Not tested | — | — |

---

## B. Elements & Components

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-B01` | Structural blocks (Section, Container, Div) | Manual | Blank project | Insert Section, nest Container, nest Divs; reorder & duplicate | Valid semantic HTML hierarchy; clean nesting in Navigator | — | Not tested | — | — |
| `CORE-B02` | Flexbox & Grid layout blocks | Manual | Open project | Insert Flex row/column and CSS Grid blocks; add child cards | Children align predictably; changing direction/columns updates live | — | Not tested | — | — |
| `CORE-B03` | Typography & interactive elements | Manual | Open project | Insert Heading (`h1`–`h6`), Paragraph, Link, Button, List | Inline text editing works; href/target traits persist | — | Not tested | — | — |
| `CORE-B04` | Media elements (Image, Video, Icons) | Manual | Open project | Insert Image, Video, and Icon; configure src/alt/size | Media renders in canvas and export; check inline SVG import behavior | — | Needs investigation | `project-format.ts:81` currently rejects `type: 'svg'` on import | — |
| `CORE-B05` | Forms, Inputs & Tables | Manual | Open project | Insert Form with inputs/labels/submit button and a Table; edit traits | Form attributes (`action`, `method`, `required`, `type`) and table cells persist | — | Not tested | — | — |
| `CORE-B06` | Navigation bars & Footers | Manual | Multi-page project | Insert Navbar and Footer; configure links; share across pages | Shared header/footer stays synchronized across all pages | — | Not tested | — | — |
| `CORE-B07` | Reusable components (Symbols) | Auto + Manual | Open project | Convert element to Component, place 2 instances across pages, edit one, rename, unlink one | Linked instances update together; unlinked instance diverges cleanly; survives save/reopen | — | Not tested | — | — |
| `CORE-B08` | Repeated edit tree integrity | Manual | Complex nested page | Perform 25+ add/delete/duplicate/reorder/nest operations, save, export | DOM tree remains valid with no duplicate IDs or broken wrappers | — | Not tested | — | — |

---

## C. Styling & Design Controls

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-C01` | Dimensions (width, height, min/max) | Manual | Selected container | Set `width`, `height`, `min-width`, `max-width`, `min-height`, `max-height` in `px`, `%`, `rem`, `vw` | Canvas and exported CSS reflect exact values with chosen units | — | Not tested | — | — |
| `CORE-C02` | Spacing (margin & padding) | Auto + Manual | Selected element | Set individual and shorthand margins/paddings, including `0`, `auto`, and negative margins | Clean CSS output; clearing a field removes the rule without corrupting others | — | Not tested | — | — |
| `CORE-C03` | Borders, radius, shadows & opacity | Manual | Selected card | Configure border width/style/color, border-radius, box-shadow, opacity | Visual result matches CSS inspector and exported site | — | Not tested | — | — |
| `CORE-C04` | Backgrounds (colors, gradients, images) | Manual | Selected section | Apply solid color, background image, `cover`/`contain`, position, repeat | Renders cleanly in canvas, preview, and exported ZIP | — | Not tested | — | — |
| `CORE-C05` | Typography controls | Manual | Selected heading & paragraph | Set font-family, font-size, font-weight, line-height, letter-spacing, text-align, decoration, transform, color | All properties apply and export accurately | — | Not tested | — | — |
| `CORE-C06` | Flexbox controls | Manual | Flex container with 3 children | Configure `display: flex`, direction, wrap, justify-content, align-items, gap, flex-grow/shrink | Children respond immediately; no conflicting inline styles | — | Not tested | — | — |
| `CORE-C07` | CSS Grid controls | Manual | Grid container with 6 children | Configure `display: grid`, `grid-template-columns`, `grid-template-rows`, `gap`, alignment | Grid tracks render cleanly in canvas and export | — | Not tested | — | — |
| `CORE-C08` | Positioning, z-index, overflow, visibility | Manual | Overlapping elements | Test `relative`, `absolute`, `sticky`, `fixed`, `z-index`, `overflow: hidden/auto`, `display: none` | Layering and clipping match standard CSS behavior | — | Not tested | — | — |
| `CORE-C09` | Transforms | Manual | Selected element | Apply translate, rotate, scale, transform-origin | Works cleanly in canvas and exported CSS | — | Not tested | — | — |
| `CORE-C10` | CSS Variables (Design Tokens) & Custom CSS | Auto + Manual | Open project | Create `:root` tokens, reference `var(--token)` in styles, add project Custom CSS, export | Cascade order is predictable (tokens → component CSS → custom CSS); no unintended overrides | — | Not tested | — | — |

---

## D. Responsive Design

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-D01` | Built-in & custom viewports | Manual | Open project | Switch Desktop (`1280px`), Laptop/custom, Tablet (`768px`), Mobile (`390px`), Reflow (`320px`) | Viewport resizes accurately; styles apply to active media query only | Built-in Desktop/Tablet/Mobile switching verified in Chromium (`Test E`); custom breakpoints not yet tested | Passed | Browser verified partial (Playwright Chromium, `Test E`); custom breakpoints + manual QA pending | `#36` |
| `CORE-D02` | Breakpoint isolation | Auto + Manual | Styled card on Desktop | Override width/font-size/flex-direction on Mobile; switch back to Desktop | Desktop styles remain intact; Mobile override only triggers below breakpoint | — | Not tested | — | — |
| `CORE-D03` | Responsive visibility & navigation | Manual | Multi-page site with navbar | Hide/show elements per breakpoint; test mobile navbar collapse/wrap | No horizontal overflow at `320px` or `390px` | — | Not tested | — | — |
| `CORE-D04` | Image scaling & text wrapping | Manual | Page with large images & long headings | Inspect at `1280px`, `768px`, `390px`, `320px` | Images scale cleanly (`max-width: 100%`); text wraps without clipping | — | Not tested | — | — |
| `CORE-D05` | Mobile editor usability | Manual | Real phone or mobile emulation (`390x844` & `320px`) | Open panels, insert element, edit text, adjust style, save, reopen | Zero horizontal overflow in editor shell; touch targets accessible | `390x844` Chromium viewport verified zero horizontal overflow (`scrollWidth <= clientWidth`) in `Test E`; real touch device QA pending | Passed | Browser verified (Playwright Chromium 390x844); real iOS/Android touch QA pending | `#36` |
| `CORE-D06` | Independent exported site responsiveness | Manual | Exported ZIP opened directly in browser | Open exported `index.html` outside Likha and resize across all widths | Layout matches editor previews identically | — | Not tested | — | — |

---

## E. Asset Management

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-E01` | Upload raster images (PNG, JPEG, WebP, GIF) | Auto + Manual | Open project | Upload images via file picker and drag-and-drop; insert onto canvas | Images appear in Asset Library with previews and render on canvas | — | Not tested | — | — |
| `CORE-E02` | Upload video / other supported media | Manual | Open project | Attempt to upload/reference video or other media | Supported media works or gives clear guidance; exported paths remain valid | — | Needs investigation | `site-export.ts:109` currently only extracts raster `data:image/*` | — |
| `CORE-E03` | Remove, rename & replace assets | Manual | Asset used on 2 pages | Attempt to delete used asset (check warning), rename asset, replace asset | Warning lists references before delete; replace updates references cleanly | — | Not tested | — | — |
| `CORE-E04` | Reuse assets across pages & alt text | Manual | 2-page project | Place same image on Page 1 & Page 2; set distinct alt text & dimensions | Single deduplicated file in `assets/` on export; alt text preserved on each `<img>` | — | Not tested | — | — |
| `CORE-E05` | Broken asset references & persistence | Manual | Project with local & remote images | Save, close, reopen, export `.likha.json`, re-import, export `.zip` | No broken `src` URLs; asset paths resolve offline in exported ZIP | — | Not tested | — | — |

---

## F. Animations & Interactions

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-F01` | Interactive CSS states | Manual | Button & link elements | Style `:hover`, `:focus`, `:active`, `:focus-visible` states; preview & export | All 4 states activate properly in preview and exported HTML | — | Not tested | — | — |
| `CORE-F02` | CSS transitions (duration, timing, delay) | Manual | Styled card | Add transition on color/transform/shadow with timing function & delay | Smooth transition in preview and exported site | — | Not tested | — | — |
| `CORE-F03` | Basic animations & interaction triggers | Auto + Manual | Section & cards | Apply entrance/hover animation; verify in Preview and exported ZIP | Animations run in exported site (including `likha-motion.js` if used) and respect `prefers-reduced-motion` | — | Not tested | — | — |
| `CORE-F04` | Responsive animation behavior | Manual | Mobile & desktop viewports | Inspect animated elements on narrow screens | Animations do not cause horizontal scrollbars or layout shifts | — | Not tested | — | — |

---

## G. Pages & Navigation

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-G01` | Create, rename, duplicate, delete pages | Auto + Manual | Open project | Create About/Contact pages, duplicate one, rename slug, delete copy | Page list updates accurately; deleted page does not leave broken links or crash | — | Not tested | — | — |
| `CORE-G02` | Reorder pages & Home page selection | Manual | 3-page project | Change page order / designate Home page; export ZIP | Designated Home page always exports as `index.html` | — | Not tested | — | — |
| `CORE-G03` | Page-specific metadata & `404.html` | Auto + Manual | Multi-page project | Set per-page SEO title, meta description, OG tags, `noindex`, and custom 404 | Exported HTML `<head>` contains exact escaped metadata for each page | — | Not tested | — | — |
| `CORE-G04` | Internal & external navigation links | Manual | Multi-page exported ZIP | Click every internal navbar/footer link and external link in exported site | All internal links resolve to valid `.html` files without dead 404s | — | Not tested | — | — |
| `CORE-G05` | Page-level styles vs shared components | Manual | 2 pages sharing header | Style a unique element on Page 2 without affecting Page 1; edit shared header | Page-specific styles stay scoped; shared header updates everywhere | — | Not tested | — | — |

---

## H. Basic Static CMS

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-H01` | Create collection & define fields | Auto + Manual | Open project | Create `Posts` collection with title, slug, date, summary, body, image fields | Schema saves cleanly in project data | — | Not tested | — | — |
| `CORE-H02` | Add, edit, delete & draft entries | Auto + Manual | `Posts` collection | Add 3 entries (2 published, 1 draft), edit one, delete one | Published entries appear; drafts stay excluded from public ZIP export | — | Not tested | — | — |
| `CORE-H03` | Bind collection list to page layout | Auto + Manual | Home/Blog page | Insert CMS list bound to `Posts`; style card layout | List renders all published entries with working links to detail pages | — | Not tested | — | — |
| `CORE-H04` | Generate & export static detail pages | Auto + Manual | Bound `Posts` collection | Export `.zip` and open generated detail HTML files independently | Each published entry has a standalone HTML page with shared header/footer and valid CSS | — | Not tested | — | — |

---

## I. Saving, Autosave & Version History

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-I01` | Autosave & save indicators | Manual | Open project | Make edits, wait for autosave, observe indicator | Indicator transitions cleanly (`Unsaved` → `Saving` → `Saved in this browser`) | — | Not tested | — | — |
| `CORE-I02` | Recovery after refresh & accidental close | Manual | Open project with recent edits | Edit, wait for save, hard-refresh browser (`F5`) and close/reopen tab | Latest saved state loads completely without data loss | — | Not tested | — | — |
| `CORE-I03` | Multi-tab conflict detection | Auto + Manual | Same project open in Tab A and Tab B | Save in Tab A, then attempt to save in Tab B | Tab B detects revision conflict, refuses silent overwrite, and offers backup/reload | — | Not tested | — | — |
| `CORE-I04` | Version history & restore | Auto + Manual | Project saved 5+ times | Open Version History, restore version #2, reload | Restored version loads cleanly and writes a new revision without erasing history | — | Not tested | — | — |
| `CORE-I05` | Interrupted save & storage quota handling | Manual | Simulated storage error / full quota | Trigger save failure | Explicit error banner shown; unsaved edits stay in editor with export backup option | — | Not tested | — | — |

---

## J. Importing & Exporting

| Test ID | Feature | Type | Preconditions | Steps to reproduce | Expected result | Actual result | Test status | Notes | Related issue |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CORE-J01` | Editable project round-trip | Auto + Manual | Multi-page project with CMS, assets, tokens, animations | Export editable project JSON → delete local copy → import JSON → reopen | Zero loss of pages, styles, breakpoints, assets, symbols, CMS, or animations | — | Not tested | Required gate before Phase 5 format migration | — |
| `CORE-J02` | Standalone static ZIP export | Auto + Manual | Multi-page project | Export `.zip`, extract to local folder, open via `python3 -m http.server` | All pages, CSS, images, CMS pages, links, and animations work with zero Likha dependency | `website.zip` downloaded, unzipped, `index.html` rendered cleanly in isolated browser tab with zero `pageerror`s (`Test F`) | Passed | Browser verified (Playwright Chromium, `Test F`); multi-page + CMS manual hosting QA pending | `#36` |
| `CORE-J03` | Security hygiene of exported ZIP | Auto + Manual | Project with CMS drafts & private metadata | Inspect every file inside exported `.zip` | Zero `.likha.json`, zero CMS drafts, valid `_headers` CSP, no broken external dependencies | Verified `_headers` present and zero `.likha.json` files inside downloaded `website.zip` (`Test F`) | Passed | Browser verified (Playwright Chromium, `Test F`); CMS draft exclusion manual QA pending | `#36` |
| `CORE-J04` | Backward-compatible imports | Auto + Manual | Legacy `.silex.json`, `.likha.json` v1, Silex V3 `website.json` | Import each fixture into Likha Web | Valid files import cleanly with clear warnings for any unsupported legacy features | — | Not tested | — | — |
| `CORE-J05` | Invalid & adversarial import rejection | Auto + Manual | XSS/script/prototype-pollution/corrupt JSON fixtures | Attempt import | Rejected safely with clear error; active project unaffected | — | Not tested | — | — |

---

## Realistic End-to-End Test Projects

Build, save, reopen, export, and independently host these five realistic projects in real browsers (Chromium, Firefox, Safari/WebKit, and mobile viewports) to uncover issues that unit tests miss:

| Project ID | Scenario | Core Capabilities Exercised | Target Phase | Status |
| :--- | :--- | :--- | :---: | :--- |
| `PROJ-01` | **Personal Portfolio** | Single-page + About/Contact, Flexbox/Grid project gallery, typography scale, `:hover` states, local raster images with alt text, mobile reflow (`320px`–`1280px`). | Phase 1–2 | Not created |
| `PROJ-02` | **Small Business Website** | 4–5 pages (Home, Services, Pricing, About, Contact), shared Header & Footer symbols, contact form with validation, SEO metadata + `404.html`, Google Maps sandboxed embed. | Phase 2–4 | Not created |
| `PROJ-03` | **Multi-Page Blog with Static CMS** | `Articles` + `Authors` collections, published & draft entries, dynamic list layout, generated static detail pages, internal navigation links, full ZIP export verification. | Phase 4 | Not created |
| `PROJ-04` | **Responsive Landing Page** | Hero, feature grid, testimonials, FAQ, pricing cards, custom breakpoints, global design tokens, CSS transitions & scroll-reveal animations, zero horizontal overflow across all devices. | Phase 2–3 | Not created |
| `PROJ-05` | **Complex Multi-Component Showcase** | 8+ pages, 500+ DOM nodes, nested reusable components (linked & unlinked), 15+ reused assets across pages, Custom CSS, version history rollbacks, full `.likha.json` round-trip + standalone ZIP hosting test. | Phase 5–7 | Not created |
