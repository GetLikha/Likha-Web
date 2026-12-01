# Likha Web Architecture

## 1. Core Architectural Decision: Retain GrapesJS/Silex Engine, Isolate Likha Web

Likha Web is built on a fork of Silex V3 (upstream commit `b159d24303b64923157ec77eaf68122a29e4ed46`). Rather than rewriting a visual WYSIWYG engine from scratch, Likha Web ships a dedicated, clean browser application under `editor/vibe/` and an optional Cloudflare Worker + D1 backend under `server/vibe/`:

- **Reused upstream assets:** GrapesJS (`0.23.9`) plus Silex's `blocks`, `body-remap`, `css-props`, and `semantic` plugins.
- **Excluded legacy surface:** The legacy Express server, filesystem connectors, AI-capabilities plugin, and desktop MCP are not bundled into Likha Web's production build (`dist/vibe/`).
- **Dual-mode storage adapter:** `editor/vibe/platform-client.ts` probes `/api/config` once on startup and transparently selects either browser-local IndexedDB (`ProjectStore`) or the same-origin Cloudflare Worker (`CloudProjectStore`).

---

## 2. Editor & Export Data Flow

```mermaid
flowchart TD
  A["editor/vibe/index.ts\n(Bootstrap & Autosave Coordinator)"] --> B["editor/vibe/editor/editor-config.ts\n(GrapesJS Init + Live Attribute Guard)"]
  A --> C["editor/vibe/editor/panels.ts\n(Pages · Components · Tokens · Plugins · Assets · CMS)"]
  A --> D["editor/vibe/editor/dialogs.ts\n(Custom CSS · Plugins · Embeds · HTML · Breakpoints · CMS)"]
  A --> E["editor/vibe/editor/palette-commands.ts\n(Ctrl/Cmd+K Command Palette)"]
  A --> F["editor/vibe/ui/simple-mode.ts\n(Canva-Style Toolbar Sync)"]

  B --> G["GrapesJS ProjectData"]
  G --> H["editor/vibe/project-format.ts\n+ editor/vibe/shared/security.ts"]
  H -->|"Local Edition"| I[("IndexedDB\n20 Revisions")]
  H -->|"Cloud Edition"| J["PUT /api/projects/:id"]
  G --> K["editor/vibe/site-export.ts\n(Single-Pass Shared CSS + ZIP)"]
  K --> L["website.zip\nindex.html · assets/ · _headers"]
```

---

## 3. Custom CSS & Plugin Pipeline

All CSS layers — Global Design Tokens (`vibeTokens`), Custom CSS Plugins (`vibeCssPlugins`), GrapesJS component CSS, Interaction CSS, and Project Custom CSS (`vibeCustomCss`) — pass through the single shared validator in `editor/vibe/shared/security.ts` on both client and Worker.

```mermaid
flowchart LR
  IN[".css / .likha-plugin.json\nor Editor Dialog"] --> VAL["shared/security.ts\nUNSAFE_CSS_RE · Byte Caps\nDOMPurify / HTMLRewriter"]
  VAL -->|"Valid"| MGR["CssPluginManager\n(editor/vibe/css-plugins.ts)"]
  MGR --> CANVAS["Canvas iframe <style id='vibe-css-plugins'>\n(body -> .gjs-body remapped)"]
  MGR --> BLOCKS["GrapesJS Blocks Panel\n(Category: Plugins)"]
  MGR --> EXPORT["site-export.ts\n(Inlined in exported <style>)"]
  VAL -->|"Cloud Save"| D1["server/vibe/projects.ts\n(Re-validated server-side)"]
```

---

## 4. Cloudflare Worker & D1 Backend Architecture

```mermaid
flowchart TD
  REQ["HTTPS Request"] --> W["server/vibe/index.ts\nHTTPS Redirect · Origin Check · Error Handler"]
  W -->|"Non-/api/*"| ASSETS["env.ASSETS\n(Static dist/vibe/)"]
  W -->|"/api/config"| CFG["Public Config JSON"]
  W -->|"/api/auth/email/*\n/api/auth/google/*"| AUTH["server/vibe/auth.ts\nBrevo OTP · Google OIDC PKCE"]
  W -->|"Authenticated Routes"| SESS["server/vibe/session.ts\nSession Cookie · CSRF · Rate Limits"]
  SESS -->|"/api/session\n/api/account\n/api/auth/logout*"| ACCT["server/vibe/account.ts\n(requireFresh for high-risk)"]
  SESS -->|"/api/projects/*"| PROJ["server/vibe/projects.ts\nOwner-Scoped · Optimistic Revision\nUTF-16-Safe 32k Chunks"]
  SESS -->|"/api/admin/*"| ADM["server/vibe/admin.ts\nRole=admin + requireFresh"]
  AUTH & ACCT & PROJ & ADM --> D1[("Cloudflare D1\n0001_platform.sql")]
```

### Security Invariants
1. **Script-disabled canvas:** The GrapesJS canvas iframe uses `sandbox="allow-same-origin"` (never `allow-scripts`) plus a strict `script-src 'none'` CSP.
2. **Opaque preview sandbox:** Live previews run in an opaque `sandbox="allow-scripts"` iframe (without `allow-same-origin`) with a per-preview random token for internal page navigation.
3. **Zero client trust:** Every cloud save re-validates structure, `vibeCms`, `vibeCustomCss`, `vibeCssPlugins`, and embedded HTML via Cloudflare's streaming `HTMLRewriter` in `server/vibe/projects.ts`.
4. **Tenant isolation:** Every D1 project read/write/delete binds `owner_id = auth.user.id` in parameterized SQL statements; atomic `DB.batch()` updates prevent silent overwrites via `expectedRevision`.

---

## 5. Planned Milestone 3–5 Architecture (Design Proposals)

- **M3 Multi-user collaboration:** Cloudflare Durable Objects (free-tier SQLite-backed rooms) for real-time presence and Yjs/CRDT state sync, with D1 remaining the durable checkpoint store and workspace membership/role ledger (`owner`, `editor`, `viewer`).
- **M4 Direct publishing:** OAuth/GitHub App integration to commit static build output directly to a user's GitHub repository and trigger Cloudflare Pages deployments without manual ZIP uploads.
- **M5 Usage guardrails:** App-side D1 counters + Cloudflare Analytics monitoring enforcing the 70% warning / 75% critical / 80% hard ceiling on all free-tier quotas.
