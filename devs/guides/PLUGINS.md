# Likha Web Plugin Architecture

Likha Web supports two complementary extension models modeled on open-source website builders (**GrapesJS**, **Silex V3**, **Open Props**, and **Animate.css**) while preserving our strict script-disabled canvas security boundary (`SECURITY.md`).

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

Register build-time plugins in `editor/vibe/index.ts` inside `grapesjs.init({ plugins: [...] })`. For visitor-facing interactive motion in exported sites, extend the audited first-party progressive enhancement runtime (`public/likha-motion.js`) so exported sites remain free of inline scripts and `eval`.
