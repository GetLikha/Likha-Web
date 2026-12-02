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
  A --> C["editor/vibe/editor/panels.ts\n(Pages · Components · Tokens · Assets · CMS)"]
  A --> D["editor/vibe/editor/dialogs.ts\n(Custom CSS · Embeds · HTML · Breakpoints · Tokens · CMS)"]
  A --> E["editor/vibe/editor/palette-commands.ts\n(Ctrl/Cmd+K Command Palette)"]
  A --> F["editor/vibe/ui/simple-mode.ts\n(Simple-Mode Toolbar Sync)"]
  A --> P["editor/vibe/editor/preview-controller.ts\n& project-dialogs.ts"]
  A -.->|"Gated by shared/feature-flags.ts (default: false)"| FRZ["editor/vibe/editor/frozen-integrations.ts\n(Lazy-loaded Collab · Publish · AI · Search · Store · Plugins)"]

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
  MGR --> CANVAS["Canvas iframe <style id='vibe-css-plugins'>\n(body -> .silex-page-body remapped)"]
  MGR --> BLOCKS["GrapesJS Blocks Panel\n(Category: Plugins)"]
  MGR --> EXPORT["site-export.ts\n(Inlined in exported <style>)"]
  VAL -->|"Cloud Save"| D1["server/vibe/projects.ts\n(Re-validated server-side)"]
```

---

## 4. Cloudflare Worker & D1 Backend Architecture (Frozen Until Phase 9)

> **Stabilization Status:** Implemented and covered by 28 Miniflare (`workerd` + D1 + `CollabRoom`) integration tests (`Automated-test verified`), but **frozen from new feature work** while Phases 1–7 stabilize the core browser editor.

```mermaid
flowchart TD
  REQ["HTTPS Request"] --> W["server/vibe/index.ts\nHTTPS Redirect · Origin Check · Error Handler"]
  W -->|"Non-/api/*"| ASSETS["env.ASSETS\n(Static dist/vibe/)"]
  W -->|"/api/config\n/api/region"| CFG["Public Config & Region JSON"]
  W -->|"/api/auth/email/*\n/api/auth/google/*\n/api/auth/github/*"| AUTH["auth.ts · github-auth.ts\nBrevo OTP · Google OIDC · GitHub OAuth"]
  W -->|"Authenticated Routes"| SESS["server/vibe/session.ts\nSession Cookie · CSRF · Rate Limits"]
  SESS -->|"/api/session\n/api/account\n/api/auth/logout*"| ACCT["server/vibe/account.ts\n(requireFresh for high-risk)"]
  SESS -->|"/api/projects/*"| PROJ["server/vibe/projects.ts\nOwner/Role-Scoped · Optimistic Revision\nUTF-16-Safe 32k Chunks"]
  SESS -->|"/api/orgs/*\n/api/projects/*/collab*\n/api/projects/*/publish*"| PLAT["organizations.ts · collaboration.ts\ncollab-room.ts (DO) · publishing.ts"]
  SESS -->|"/api/admin/*"| ADM["server/vibe/admin.ts\nRole=admin + requireFresh"]
  AUTH & ACCT & PROJ & PLAT & ADM --> D1[("Cloudflare D1\n0001_platform.sql\n0002_collaboration.sql\n0003_orgs_and_publishing.sql")]
```

### Security Invariants
1. **Script-disabled canvas:** The GrapesJS canvas iframe uses `sandbox="allow-same-origin"` (never `allow-scripts`) plus a strict `script-src 'none'` CSP.
2. **Opaque preview sandbox:** Live previews run in an opaque `sandbox="allow-scripts"` iframe (without `allow-same-origin`) with a per-preview random token for internal page navigation.
3. **Zero client trust:** Every cloud save re-validates structure, `vibeCms`, `vibeCustomCss`, `vibeCssPlugins`, `vibeStore`, `vibeSearch`, and embedded HTML via Cloudflare's streaming `HTMLRewriter` in `server/vibe/projects.ts`.
4. **Tenant isolation:** Every D1 project read/write/delete uses parameterized `.bind(...)` queries with server-side ownership/role resolution (`resolveProjectAccess`); atomic `DB.batch()` updates prevent silent overwrites via `expectedRevision`.

---

## 5. Architecture Decision Records & Research

- **Project File Format & Serialization:** [`devs/architecture/PROJECT-FORMAT-TDR.md`](architecture/PROJECT-FORMAT-TDR.md) — compares raw GrapesJS `ProjectData`, Silex V3, current `.likha.json`, and a minimal versioned envelope around canonical GrapesJS `ProjectData`.
- **Community Extension Ecosystem:** [`devs/architecture/EXTENSION-ECOSYSTEM-RESEARCH.md`](architecture/EXTENSION-ECOSYSTEM-RESEARCH.md) — evaluates GrapesJS plugins, Silex extensions, sandboxed JS/TS extensions, Eleventy (11ty) SSG builds, Java/JVM out-of-browser adapters, and extension security.
- **Collaboration Implementation Note:** `server/vibe/collab-room.ts` currently implements hibernatable WebSocket presence, selection broadcasts, and bounded chat alongside whole-project `PUT` optimistic revision locking (`409 Conflict`). True CRDT/concurrent document merging is **not** implemented and is deferred to Phase 9.
- **Usage Guardrails Note:** Cloudflare free-tier 70% / 75% / 80% automatic circuit-breaker telemetry is **not** implemented and is required before reopening public hosted accounts in Phase 9.

---

## 6. ADR: Likha Studios Suite Identity & Multi-Product Integration Path

**Context:** `getlikha.com` is the home of the **Likha Studios** SaaS suite (starting with **Likha Web** and **Likha Socials**, expanding to **Likha Ads**, **Likha Apps**, and future business tools). Likha Web must ship standalone first, then integrate into a unified suite login and organization model (similar to Zoho / Google Workspace) with minimal rework and **$0 infrastructure overhead** on Cloudflare’s free tier.

### Domain Topology
- `getlikha.com` — Likha Studios marketing portal & future app launcher
- `web.getlikha.com` — **Likha Web** (launched standalone here from day one)
- `socials.getlikha.com`, `ads.getlikha.com`, `apps.getlikha.com` — future suite products
- `accounts.getlikha.com` — future **Likha ID** Worker + D1 (shared auth, organizations, beta/plan access)

### Two-Phase Migration Strategy
1. **Phase 1 (Standalone Likha Web — Current):**
   - Keep suite-level tables (`users`, `identities`, `sessions`, `organizations`, `organization_members`, `organization_invites`, `beta_invites`, `email_challenges`, `oauth_states`) logically distinct from Likha Web product tables (`projects`, `project_versions`, `project_chunks`, `project_members`, `project_chat`, `provider_connections`, `project_publish_targets`, `project_deployments`).
   - All `users.id` and `organizations.id` primary keys are immutable **UUIDs** so records migrate across databases without ID collisions.
2. **Phase 2 (Unified Likha Studios SSO — When Likha Socials Launches):**
   - Extract the suite-level tables into a dedicated `likha-accounts` D1 database behind `accounts.getlikha.com`.
   - Connect `web.getlikha.com` and `socials.getlikha.com` to `likha-accounts` via **Cloudflare Service Bindings** (free, zero-latency internal Worker RPC) plus a standard OAuth2/OIDC redirect flow for sign-in.
   - Keep session cookies **host-only** (`__Host-` per product subdomain) minted from short-lived signed handoff tokens so a vulnerability in one product cannot read another product’s cookie.
   - Only `server/vibe/session.ts` and `server/vibe/organizations.ts` need to delegate to `env.LIKHA_ACCOUNTS`; editor, collaboration, and publishing modules remain unchanged.

### Standing Engineering Rules for Suite Compatibility
1. **Auth/Org boundary:** Route all session and organization membership checks through `server/vibe/session.ts` and `server/vibe/organizations.ts`; avoid scattering direct `users`/`organizations` SQL joins into new product features.
2. **No product columns on suite tables:** Keep Likha Web–specific data (publishing tokens, targets, site preferences) in product tables keyed by `user_id` or `org_id`.
3. **Suite-ready UI wording:** Refer to accounts and organizations as **Likha Account** and **Likha Organization** in `/signin` and `/dashboard`, and keep the top-left brand header ready for a future 9-dot **Likha Studios App Switcher**.
