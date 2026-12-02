# Community Extension Ecosystem Research

**Status:** Research Only — **Do NOT implement until Phase 8** (after Phases 1–7 core editor stabilization is complete and verified).  
**Date:** 2026-12-02  
**Goal:** Evaluate the technical feasibility, adapter requirements, and security boundaries for supporting community extensions in Likha Web without compromising editor stability, lightweight performance, or canvas security.

---

## 1. Core Security Constraint (Non-Negotiable Baseline)

Likha Web's editor canvas currently runs inside an iframe with `sandbox="allow-same-origin"` (**without** `allow-scripts`) and a `script-src 'none'` CSP (`editor/vibe/editor/editor-config.ts`). The editor shell itself runs on the same origin as IndexedDB (and, in cloud mode, `__Host-` session cookies).

**Consequence:** Executing untrusted third-party JavaScript directly inside the editor's main browser window gives that extension full access to:
- All user projects in IndexedDB.
- Authenticated session APIs (if cloud mode is active).
- DOM manipulation of the editor UI and exported HTML/JS.

Therefore, **any community extension architecture must explicitly distinguish between**:
1. **Declarative / data-only extensions** (safe to run in-browser with schema + DOMPurify validation).
2. **Sandboxed runtime extensions** (isolated in Web Workers or opaque cross-origin iframes via `postMessage` RPC).
3. **Build-time / CLI / external service extensions** (run outside the browser during static site generation or via an explicit local/server adapter).
4. **Trusted first-party / self-hosted build-time plugins** (compiled into the bundle by the operator).

---

## 2. Extension Types Evaluated

### A. GrapesJS Plugins

GrapesJS plugins are JavaScript functions with the signature `(editor: Editor, options?: Record<string, unknown>) => void` that mutate `editor.Components`, `editor.Blocks`, `editor.Commands`, `editor.Panels`, `editor.Traits`, `editor.StyleManager`, and `editor.StorageManager`.

| Aspect | Assessment |
| :--- | :--- |
| **Feasibility** | **High** for build-time / trusted plugins; **Medium (with adapter)** for declarative subset; **Low (unsafe)** for arbitrary untrusted npm plugins at runtime in the browser. |
| **What works well** | Plugins that register blocks, component types, traits, style properties, and commands (e.g., `grapesjs-blocks-basic`, `grapesjs-plugin-forms`, `grapesjs-style-bg`). |
| **What breaks or conflicts** | Plugins that inject custom UI into `editor.Panels` (Likha uses `panels: { defaults: [] }` with custom shell chrome), load external CDN fonts/icons (blocked by Likha's CSP), or attach inline component `script` strings (blocked by `validateProject` and `jsInHtml: false`). |
| **Recommended Path** | 1. Keep standard GrapesJS plugin support for **self-hosted / build-time** extensions.<br>2. For community runtime extensions, provide a **Likha Adapter API** that translates declarative JSON/sandboxed RPC calls into safe `editor.Blocks.add`, `editor.Components.addType` (script-free), and `editor.Traits` registrations.<br>3. Never promise universal drop-in compatibility with arbitrary npm GrapesJS plugins. |

### B. Silex Extensions

Upstream Silex V3 supports two plugin surfaces (`common/silex-plugins/`):
- **Client plugins:** JS modules hooking into Silex's GrapesJS instance and client config (`editor/config.ts`).
- **Server plugins:** Node.js Express middleware, storage connectors (`FsStorage`, `GitlabConnector`), and hosting/publication hooks (`server/plugins/`).

| Aspect | Assessment |
| :--- | :--- |
| **Feasibility** | **Partial.** Client-side GrapesJS-level Silex plugins (like `blocks`, `body-remap`, `css-props`, `semantic`) already work at build time. Server-side Silex plugins rely on Node.js `express`, `fs`, and `cookie-session`, which are **incompatible** with browser-only Local Edition and Cloudflare Workers. |
| **Adapter Requirements** | Silex client plugins that depend on `silex-events` or `/api/website/*` endpoints need a thin compatibility shim. Silex server plugins cannot run in Cloudflare Workers without being rewritten to Web Standard Fetch APIs. |
| **Recommended Path** | Support a documented subset of **Silex client plugins** (build-time) and maintain **Silex V3 project import/export** compatibility (`website.json`). Do **not** promise compatibility with Silex Node/Express server plugins. |

### C. JavaScript & TypeScript Community Extensions

Allowing community developers to author extensions in JS/TS with a documented SDK.

| Aspect | Assessment |
| :--- | :--- |
| **Feasibility** | **High**, if designed around a capability-based sandbox (similar to Figma plugins or Penpot plugins). |
| **Architecture Pattern** | Run untrusted JS/TS extension code inside a **sandboxed Web Worker** or **opaque iframe (`sandbox="allow-scripts"`, no `allow-same-origin`)**. Communicate with Likha's editor host over a typed, versioned `postMessage` JSON-RPC bridge (`@likha/extension-sdk`). |
| **Lifecycle Hooks** | `onActivate`, `onDeactivate`, `onSelectionChange`, `onBeforeExport` (transform AST/HTML safely), `onCommand(id)`. |
| **Permissions Model** | Manifest declares explicit capabilities: `blocks:register`, `styles:read`, `styles:write`, `assets:read`, `export:transform`, `network:none` (default deny). Users approve permissions on install. |
| **Versioning** | SemVer manifest (`likhaApiVersion: "^1.0"`), immutable integrity hash (`sha256`), and clean uninstall that leaves no orphan state in projects. |

### D. Static Site Generation (SSG) Integrations (Eleventy / 11ty & Others)

Upstream Silex already includes Eleventy (`11ty`) and Liquid template helpers (`editor/grapesjs/cms/eleventy.ts`, `liquid.ts`).

| Aspect | Assessment |
| :--- | :--- |
| **Feasibility** | **Very High** — and directly aligned with Likha Web's zero-runtime static export philosophy. |
| **How It Works** | Likha exports a clean **SSG Source Bundle** (templates + static CMS JSON/Markdown collections + `assets/` + `.eleventy.js` config) instead of (or alongside) pre-rendered HTML. Community build-time extensions (11ty plugins, PostCSS, image optimizers, RSS/sitemap generators, Tailwind/UnoCSS) run at **build time** (locally via Node CLI or in GitHub Actions) with zero browser runtime cost. |
| **Security Benefit** | Build-time SSG plugins never execute inside the Likha editor origin and never touch user sessions. |
| **Recommended Path** | Prioritize **Eleventy (11ty) export compatibility** in Phase 6/8 as the cleanest way to unlock a massive existing ecosystem of static site plugins without bloating the browser editor. |

### E. Java Packages

| Aspect | Assessment |
| :--- | :--- |
| **Feasibility** | **Feasible ONLY out-of-browser** via an external service, local JVM CLI/adapter, or CI/CD build-time pipeline. |
| **Hard Boundary** | **Never attempt to execute arbitrary Java bytecode inside the browser** (no JVM-in-WASM runtime bundled into Likha Web; it would add tens of megabytes of payload, break startup performance, and introduce severe sandbox risks). |
| **Viable Integration Patterns** | 1. **Build-time CLI / Pipeline Adapter:** Export Likha's portable project JSON or static HTML/CMS bundle and run a Java/JVM tool (e.g., Maven/Gradle plugin, JBake, custom Java static processor, enterprise CMS bridge) as a post-export step.<br>2. **External HTTP/Webhook Extension Service:** A user-hosted Java microservice (Spring Boot / Quarkus / Micronaut) communicating with Likha via a documented, explicitly consented webhook or export-hook API (for example, enterprise content feeds, PDF generation, or custom deployment targets). |
| **Recommended Path** | Postpone until Phase 8+; support via **documented portable project schema + build-time CLI hooks**, not an in-browser JVM. |

---

## 3. Extension Security Research

| Security Area | Threat | Required Mitigation Before Launch |
| :--- | :--- | :--- |
| **Sandboxing** | Extension steals IndexedDB projects or auth cookies | Opaque iframe (`sandbox="allow-scripts"`, no `allow-same-origin`) or Worker sandbox; zero direct DOM/window access to editor shell. |
| **Permissions** | Extension exfiltrates private site content to third-party servers | Default `connect-src 'none'` CSP inside extension sandbox; explicit user-approved capability grants in manifest. |
| **Export Injection** | Extension injects malicious `<script>` into exported HTML | All extension-contributed HTML/CSS passes through `shared/security.ts` + DOMPurify; exported JS requires explicit user opt-in and hash pinning. |
| **Dependency Management** | Bloated or vulnerable transitive npm trees | Require extensions to ship self-contained, pre-bundled ESM files (no runtime CDN `import()` or arbitrary npm resolution). |
| **Version Compatibility** | Core editor upgrades break community extensions | Versioned Host API (`likhaApiVersion`) with strict deprecation windows and automatic safe-disable on API mismatch. |
| **Installation & Removal** | Corrupted state or lingering side effects after uninstall | Extensions cannot mutate core project schema outside their namespaced `likha.extensions[pluginId]` key; uninstall cleanly removes hooks and UI. |
| **Update Mechanisms** | Silent supply-chain takeover via auto-updating remote scripts | **Never auto-execute remote code from GitHub/CDNs.** Require explicit user approval, pinned version tags, and Subresource Integrity (`SHA-256`) verification. |
| **Supply-Chain Security** | Compromised community repo or typosquatting | Curated signed registry for official extensions; clear "Unverified Community Extension" warning + permission diff for third-party installs. |

---

## 4. Summary: Feasible Now vs. Requires Adapters vs. Postpone

| Category | Decision | Target Phase |
| :--- | :--- | :--- |
| **Declarative CSS Packs (`.likha-plugin.json`)** | Already implemented (safe, data-only); review & harden | Phase 2 / 8 |
| **Eleventy (11ty) / SSG Source Export** | High value, zero browser bloat, safe build-time extensibility | Phase 6 / 8 |
| **Sandboxed JS/TS Extension API (iframe/Worker RPC)** | Feasible with strict manifest + permission sandbox | Phase 8 |
| **GrapesJS Plugins (subset via Adapter / Build-time)** | Feasible for blocks/components/traits; no universal runtime guarantee | Phase 8 |
| **Silex Client Plugins (subset)** | Build-time compatible; Silex Express server plugins **not** supported | Phase 8 |
| **Java Packages (Build-time CLI / External Service)** | Supported only via portable project/export hooks; **never** in-browser | Phase 8+ |
| **Public Plugin Marketplace & Auto-Sync** | High security & maintenance burden; **postponed** | Phase 9 |
