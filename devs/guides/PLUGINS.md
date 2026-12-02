# Likha Web Plugin Architecture

> [!NOTE]
> **Core Stabilization Freeze:** The `/plugins` marketplace (`editor/vibe/plugins.ts`, `plugin-host.ts`, `plugin-registry.ts`) and experimental connectors (`ai`, `penpot`, `store`, `search`) are **frozen** during Phases 1–7. Future community extensibility (GrapesJS adapters, sandboxed JS/TS extensions, Eleventy/11ty build-time hooks, and out-of-browser JVM/CLI pipelines) is researched in [`devs/architecture/EXTENSION-ECOSYSTEM-RESEARCH.md`](../architecture/EXTENSION-ECOSYSTEM-RESEARCH.md) and scheduled for **Phase 8**.

Likha Web currently contains two extension models while preserving its strict script-disabled canvas security boundary (`SECURITY.md`).

## 1. Custom CSS Plugins (Available to all users in the editor)

Under **Site → CSS plugins** (or `Ctrl/Cmd+K` → *Manage CSS plugins*), any user can:
- Enable curated built-in CSS packs (**Glassmorphism UI**, **Gradient Text & Mesh**, **Editorial Typography**, **Neo-Brutalist Cards**).
- Import any raw `.css` stylesheet (e.g., Animate.css, Hover.css, Open Props, custom utility sheets) up to **64 KiB**.
- Create, import, or export reusable **`.likha-plugin.json`** manifests that bundle validated CSS plus optional ready-to-drop HTML blocks.

### `.likha-plugin.json` Manifest Format

```json
{
  "format": "likha-css-plugin",
  "version": 1,
  "id": "my-glass-pack",
  "name": "My Glass Pack",
  "description": "Reusable frosted cards and badges.",
  "author": "Your Name",
  "enabled": true,
  "css": ".my-glass { background: rgba(255,255,255,.7); backdrop-filter: blur(12px); border-radius: 12px; padding: 24px; }",
  "blocks": [
    {
      "id": "glass-box",
      "label": "Glass box",
      "content": "<article class=\"my-glass\"><h3>Title</h3><p>Content</p></article>"
    }
  ]
}
```

### Security & Lifecycle
- Every CSS plugin is validated on import and load (`validateCssPlugin`): max 64 KiB per plugin, max 12 plugins per project, blocking `</style>`, `@import`, `javascript:`, `vbscript:`, and `expression()`.
- Optional `blocks` are validated with DOMPurify (`safeHtml`) and dynamically added/removed under the **Plugins** block category when toggled.
- Enabled plugin CSS is synced live to the canvas iframe (`<style id="vibe-css-plugins">`, with `body` remapped to `.silex-page-body`), stored in `vibeCssPlugins`, and bundled automatically into Preview and standalone static ZIP exports.

## 2. Developer JS Plugins (Build-time GrapesJS Plugins)

Arbitrary user-authored JavaScript is intentionally **not** executed at runtime inside the same-origin editor canvas (`sandbox="allow-same-origin"` without `allow-scripts`).

For first-party or self-hosted developer extensions, Likha Web uses the standard **GrapesJS plugin signature** (matching `editor/grapesjs/` and `grapesjs-plugins/`):

```ts
import type { Editor } from 'grapesjs'

export default function myBuilderPlugin(editor: Editor, opts: Record<string, unknown> = {}) {
  editor.Blocks.add('my-block', {
    label: 'My Block',
    category: 'Plugins',
    content: '<section class="wrap"><h2>Hello</h2></section>',
  })
}
```

Register build-time plugins in `editor/vibe/editor/editor-config.ts` inside `grapesjs.init({ plugins: [...] })`. For visitor-facing interactive motion in exported sites, extend the audited first-party progressive enhancement runtime (`public/likha-motion.js`) so exported sites remain free of inline scripts and `eval`.
