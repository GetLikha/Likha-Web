# Security Policy

**Likha Web `0.2.0-alpha.1`** includes a browser-local edition and an optional Cloudflare Worker + D1 cloud platform (implemented in source, not yet deployed to production). Neither edition has received an independent third-party security audit.

## Reporting a vulnerability

Do not post credentials, private project contents, or exploit details in public issues. Enable GitHub private vulnerability reporting on `GetLikha/Likha-Web` under **Settings → Security** before inviting hosted beta users, or contact `connect@getlikha.com` without attaching production secrets. Reports about unmodified upstream Silex or GrapesJS code should follow the upstream project's security policy.

## Architecture & security boundaries

### Local Edition (browser-only)
- The Likha Web browser build serves static files and does not enable the retained legacy Express server, filesystem connectors, desktop MCP, AI-capabilities plugins, or server-side publishing jobs.
- IndexedDB storage is scoped to the browser origin, not to individual OS users sharing a browser profile. It is not encrypted account storage.
- Imported projects (`.likha.json` and backward-compatible `.silex.json`) are treated as untrusted: `validateProject` enforces size (8 MiB), nesting depth (70), page count (100), and node count (100,000) limits, and rejects prototype keys, executable tags/attributes/URLs, unsafe CSS `url(javascript:...)`/`expression(...)` values, component scripts, and custom frame headers. DOMPurify complements structural validation.
- Canvas frames use `sandbox="allow-same-origin"` **without** `allow-scripts`, paired with a script-denying CSP. Never add `allow-scripts` to the same-origin editor canvas.
- Preview runs in an opaque-origin sandbox (`sandbox="allow-scripts"` without `allow-same-origin`) with a CSP permitting only the fixed first-party `vibe-preview.js` navigation bridge. Navigation messages are verified against the frame window, `null` origin, per-preview random token, and active-project filenames.
- Public website ZIP exports exclude editable project JSON and CMS drafts, include a script-disabled `_headers` CSP configuration, and contain zero Likha runtime, cookies, or tokens.

### Cloud Workspace Edition (`server/vibe/`, Cloudflare Worker + D1)
- Same-origin architecture: one Worker serves static assets and `/api/*`, avoiding cross-site auth cookies and broad CORS.
- Authentication uses short-lived single-use 8-digit email codes (Brevo, keyed hash, browser-cookie bound, attempt/cooldown/daily limits) and optional Google OpenID Connect (`openid email` scope only, PKCE, state, nonce, JWKS signature/issuer/audience/expiry/verified-email validation). Existing accounts are never auto-linked across providers.
- Sessions are random opaque tokens stored hashed in D1, delivered in `__Host-` `HttpOnly` `Secure` `SameSite=Lax` cookies (7-day expiry, max 5 per user). Writes require matching `Origin`, `Sec-Fetch-Site`, and HMAC `X-Vibe-Csrf` tokens; high-risk admin/account actions require a session authenticated within 15 minutes.
- Every project read/write/delete is scoped server-side to the authenticated owner (`WHERE id=? AND owner_id=?`) using prepared SQL statements, atomic expected-revision writes, and server-side HTMLRewriter + structural validation.
- Transport & HTTP headers: Production Worker enforces HTTPS (`301` redirect from `http://`) and `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`). All API responses return `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store`. Same-origin enforcement blocks cross-origin API access (no `Access-Control-Allow-Origin: *`).
- Build hygiene & logging: Production webpack builds explicitly disable public source maps (`devtool: false`). Unexpected API errors return generic `"Internal server error."` responses without stack traces or SQL details, while `401`/`403`/`429`/`500` security events are logged as structured JSON with tokens, cookies, passcodes, and payloads scrubbed.
- Password hashing is not applicable in the current architecture because Likha Web uses passwordless single-use email passcodes and Google OAuth (never storing user passwords). Cloudflare WAF, DDoS protection, TLS 1.2/1.3 termination, and encrypted D1 backups are configured at production deployment time.
- Production secrets (`AUTH_SECRET`, `GOOGLE_CLIENT_SECRET`, `BREVO_API_KEY`) must live exclusively in Cloudflare Worker secret storage — never in source, bundles, URLs, or logs.

## Data protection & incident response

Export independent `.likha.json` backups regularly and keep them private. Browser storage can be evicted; 20 local / 10 cloud revisions are recovery history, not an independent backup.

If a hosted credential or secret is exposed: disable the affected integration, revoke provider tokens and active sessions, rotate `AUTH_SECRET` / provider keys via Cloudflare secrets, review access logs, notify affected users, and document corrective actions.

## Remaining gates before production launch (M5–M6)

Before opening a public hosted beta: complete Milestone 5 usage monitoring (70 / 75 / 80% Cloudflare free-tier guardrails), rehearse D1 backup and restore, run dependency audits in CI, verify real Google OAuth & Brevo delivery on the production origin, and publish the AGPL-3.0-only source offer for any network-accessible deployment.
