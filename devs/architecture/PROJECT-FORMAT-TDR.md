# Technical Decision Record: Project File Format & Serialization

**Status:** Proposed (Awaiting Review; No Destructive Migration Performed)  
**Date:** 2026-12-02  
**Related Files:** `editor/vibe/project-format.ts`, `editor/vibe/silex-v3-import.ts`, `editor/vibe/connectors/grapesjs-connector.ts`, `editor/vibe/connectors/silex-connector.ts`, `server/vibe/projects.ts`

---

## 1. Context & Current Implementation

Currently, Likha Web stores and exports projects in a custom `.likha.json` (formerly `.silex.json`) envelope defined in `editor/vibe/project-format.ts`:

```json
{
  "format": "likha-web",
  "version": 1,
  "name": "My Website",
  "data": {
    "pages": [...],
    "styles": [...],
    "assets": [...],
    "symbols": [...],
    "vibeCms": { ... },
    "vibeTokens": [...],
    "vibeCustomCss": "...",
    "vibeCssPlugins": [...],
    "vibeBreakpoints": [...],
    "vibeMeta": { ... },
    "vibeStore": { ... },
    "vibeSearch": { ... }
  }
}
```

### Observed Problems with the Current Approach

1. **Unnamespaced custom keys:** Eight Likha-specific keys (`vibe*`) are attached directly to the root of GrapesJS `ProjectData`. There is no schema version for these extensions, and `silex-connector.ts` already missed two of them (`vibeStore`, `vibeSearch`) when stripping Likha-only keys.
2. **Raw GrapesJS JSON is rejected by default:** `parseProject()` rejects plain GrapesJS `ProjectData` JSON unless the user separately installs the optional `grapesjs-connector` plugin.
3. **Rigid structural rejection vs. plugin extensibility:** `validateProject()` traverses the entire tree and blocks `type: 'svg'` and non-empty `head` arrays, and does not distinguish unknown plugin metadata from unsafe payloads. Contrast this with `server-rust/README.md` (upstream Silex's storage design): *"Never transform data silently. What the server does not need to understand is written back untouched, so a key added by a GrapesJS plugin survives a save."*
4. **Dual-format confusion:** Users encounter `.likha.json`, `.silex.json`, Silex V3 `website.json`, and raw GrapesJS `ProjectData` JSON with inconsistent import paths.

---

## 2. Options Evaluated

### Option 1: Raw Native GrapesJS `ProjectData` Only

Use unmodified GrapesJS `editor.getProjectData()` JSON as both internal state and the saved/exported file format (storing Likha metadata either in GrapesJS `custom` fields or not at all).

- **Pros:** Maximum native compatibility with upstream GrapesJS tools and plugins; zero custom envelope code; trivial import/export.
- **Cons:** No top-level file format identifier, schema version, or project display name; harder to detect incompatible future schema versions safely (violates "unknown future schema versions must not be downgraded silently"); no clear place for non-GrapesJS data like Static CMS collections or site-level SEO/export settings without polluting GrapesJS root keys.

### Option 2: Upstream Silex V3 Format (`website.json` + per-page `pages/*.json`)

Adopt Silex V3's multi-file directory format (`website.json`, `meta.json`, `pages/*.json`, `assets/`).

- **Pros:** Git-diff friendly per-page files; direct compatibility with Silex Desktop and Silex V3 hosted instances.
- **Cons:** Designed for filesystem/Git repositories rather than single-document browser IndexedDB or D1 chunked storage; Silex V3 uses external GraphQL `dataSources` rather than a built-in static CMS; still requires a ZIP or virtual filesystem layer for single-file local export/import; Silex V3 schema is controlled upstream and can diverge.

### Option 3: Keep Current Custom `.likha.json` Wrapper As-Is

Retain `{ format: 'likha-web', version: 1, name, data }` with ad-hoc `vibe*` keys attached directly onto `data`.

- **Pros:** Zero migration work; existing tests pass.
- **Cons:** Perpetuates unnamespaced `vibe*` key sprawl; blocks raw GrapesJS JSON imports by default; hard for community plugins to store data safely without colliding or being dropped on export.

### Option 4: Canonical GrapesJS `ProjectData` + Minimal Versioned Compatibility Envelope (Recommended)

Make **standard GrapesJS `ProjectData`** the canonical internal representation, and wrap it in a minimal, strictly versioned envelope with a single namespaced extension block:

```json
{
  "$schema": "https://getlikha.com/schemas/likha-project-v2.json",
  "format": "likha-web",
  "schemaVersion": 2,
  "name": "My Website",
  "grapesjs": {
    "pages": [...],
    "styles": [...],
    "assets": [...],
    "symbols": [...]
  },
  "likha": {
    "cms": { ... },
    "tokens": [...],
    "customCss": "...",
    "breakpoints": [...],
    "meta": { ... },
    "extensions": {}
  }
}
```

*(Note: During Phases 1–4, internal `ProjectData` remains untouched; Phase 5 formalizes `schemaVersion: 2` only after round-trip tests pass.)*

---

## 3. Comparison Matrix

| Criterion | Opt 1: Raw GrapesJS | Opt 2: Silex V3 Dir | Opt 3: Current `.likha.json` | Opt 4: Canonical GrapesJS + Minimal Envelope |
| :--- | :---: | :---: | :---: | :---: |
| **GrapesJS Compatibility** | Highest | High | Medium | **High** (pure `grapesjs` subtree) |
| **Silex V3 Portability** | Low (needs adapter) | Highest | Medium (via adapter) | **Medium-High** (via lossless adapter) |
| **Portability (Single File)** | High | Low (requires ZIP) | High | **High** |
| **Long-Term Maintenance** | High | Medium (upstream drift) | Low (key sprawl) | **High** (clean separation) |
| **Schema Version Safety** | Poor | Medium | Good | **Excellent** |
| **Plugin Data Preservation** | High | High | Poor | **High** (dedicated `extensions` map + untouched unknown keys) |
| **Data Loss Risk** | Medium (no version guard) | Medium | Medium | **Low** |
| **Migration Complexity** | Low | High | None | **Low** (pure read-upgrader from v1) |
| **Backward Compatibility** | Breaks v1 `.likha.json` | Breaks v1 `.likha.json` | Full | **Full** (reads v1 `.likha.json`, `.silex.json`, raw GrapesJS JSON, and Silex V3 `website.json`) |

---

## 4. Recommendation

**Adopt Option 4** in **Phase 5 (Persistence, Project Compatibility, and Version History)**:

1. **Canonical internal model:** Treat GrapesJS `ProjectData` (`pages`, `styles`, `assets`, `symbols`) as the untouched canonical core. Never mutate or strip unknown GrapesJS plugin properties unless they violate security invariants (executable scripts, `on*` handlers, unsafe URLs, prototype keys).
2. **Single `likha` namespace:** Consolidate Likha-specific metadata (`cms`, `tokens`, `customCss`, `breakpoints`, `meta`, and future `extensions`) under one top-level `likha` object instead of scattering `vibe*` keys inside `ProjectData`.
3. **Universal safe importer:** Update `parseProject()` to natively accept:
   - `likha-web` v2 (canonical)
   - `likha-web` / `silex-vibe` v1 (lossless in-memory upgrade to v2)
   - Raw GrapesJS `ProjectData` JSON (sanitized & wrapped automatically)
   - Silex V3 `website.json` (converted with explicit compatibility warnings)
4. **Non-destructive migration rule:** Never run an automatic destructive migration on IndexedDB or D1 records. Upgrade v1 records lazily in memory on load, and preserve v1 read compatibility indefinitely.

---

## 5. Mandatory Pre-Migration Round-Trip Test Gate

No format migration may be merged until automated round-trip tests prove zero loss across **export → import → reopen → re-export** for:

- [ ] Elements & deeply nested component hierarchy (including semantic tags, forms, tables, lists, links).
- [ ] Component styles, class selectors, pseudo-states (`:hover`, `:focus`, `:active`, `:focus-visible`).
- [ ] Responsive styles across Desktop, Tablet, Mobile, Reflow (`320px`), and custom breakpoints.
- [ ] Assets (local raster images, alt text, dimensions, external HTTPS media, reused assets across pages).
- [ ] Multi-page structure, page order, slugs, SEO metadata, Open Graph tags, `noindex`, and `404.html`.
- [ ] Reusable components / symbols and shared header/footer sync.
- [ ] Animations, transitions, transforms, and interaction classes/attributes.
- [ ] Static CMS collections, field schemas, entries, drafts, and detail page bindings.
- [ ] Design tokens, custom CSS, and custom component attributes/properties.
- [ ] Supported plugin/extension data (verified to survive save/load untouched).
- [ ] Backward compatibility: importing real v1 `.likha.json`, `.silex.json`, raw GrapesJS JSON, and Silex V3 `website.json` fixtures.
