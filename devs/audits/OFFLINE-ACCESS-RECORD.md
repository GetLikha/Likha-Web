# Public Application Temporary Access Restriction Record

**Date:** 2026-12-02  
**Status:** **PENDING OWNER APPROVAL** (production Cloudflare resources were **not** modified without explicit authorization, per `AGENTS.md` and development rule #11).

---

## 1. Deployment Identification

Read-only inspection of `wrangler.platform.jsonc` and `wrangler deployments list --config wrangler.platform.jsonc --env production` identified the exact live deployment:

| Property | Value |
| :--- | :--- |
| **Application Domain** | `https://web.getlikha.com` (Cloudflare Custom Domain route) |
| **Cloudflare Worker Name** | `likha-web` (`env.production` in `wrangler.platform.jsonc`) |
| **Cloudflare Account** | `Gab.a.buena@gmail.com's Account` (`7b9cd1ca217c6f0978828ffd02dfa5af`) |
| **Production D1 Database** | `likha-web-prod` (`f3d1c3da-4947-4493-8a35-e03a672dae2f`) — **preserve untouched** |
| **Durable Object Binding** | `COLLAB_ROOM` (`CollabRoom`) — **preserve untouched** |
| **Latest Live Deployment** | `d148b0a2-354b-41cb-8ace-5b75a71d2521` (2026-12-02T05:10:43.773Z) |
| **Separate Marketing Website** | `https://getlikha.com` — **separate service, NOT managed by this Worker; must NOT be touched** |

### Important Scope Note

`web.getlikha.com` serves both the Likha Web product landing page (`/`, `/privacy`, `/terms`, `/security`) and the interactive application (`/editor`, `/dashboard`, `/signin`, `/plugins`, `/asensado/admin`, `/api/*`) from the single `likha-web` Worker. Taking `web.getlikha.com` offline does **not** affect `getlikha.com` or any other Likha Studios domain.

---

## 2. Why Execution Paused for Approval

Although local `wrangler` authentication is active for `gabriel.buena@getlikha.com`, modifying a live Cloudflare Worker or adding a production access gate changes live production infrastructure. Per project rules ("Do not deploy to production without my explicit approval" and "stop and request approval before changing production Cloudflare infrastructure"), no production mutation was executed during the audit phase.

---

## 3. Recommended Reversible Offline Options

### Option A — Cloudflare Zero Trust Access Gate (Recommended, Zero Code Deploy)

Restricts `web.getlikha.com` at the Cloudflare edge so only approved owner/tester emails can reach the application, while leaving the Worker, D1 database, DNS records, and `getlikha.com` 100% untouched.

- **Where:** Cloudflare Dashboard → **Zero Trust** → **Access** → **Applications** → **Add an application** → **Self-hosted**.
- **Target:** Subdomain `web`, Domain `getlikha.com` (`web.getlikha.com/*`).
- **Policy:** Allow only owner email(s) (e.g., `gabriel.buena@getlikha.com`) via One-Time PIN.
- **How to restore:** Disable or delete the Access Application in Cloudflare Zero Trust; public access resumes immediately.
- **Data impact:** Zero. All D1 tables, Durable Objects, DNS records, and Worker secrets remain intact.

### Option B — Reversible Worker Maintenance Mode (HTTP 503 Maintenance Page)

If you prefer a public-facing **"Temporarily Offline for Core Stabilization"** maintenance page on `web.getlikha.com` (returning HTTP `503 Service Unavailable` with `Retry-After` and zero API/editor access, while preserving D1 and DNS):

1. Add a minimal `MAINTENANCE_MODE` check at the top of `server/vibe/index.ts` (before `env.ASSETS` and `/api/*` dispatch) that returns a static HTML 503 maintenance page (or JSON 503 for `/api/*`) whenever `env.MAINTENANCE_MODE === 'true'`.
2. Deploy **only** that maintenance gate (not experimental code) to `likha-web` (`--env production`) with `MAINTENANCE_MODE = "true"`, and optionally set `SIGNIN_DISABLED = "true"` as defense-in-depth.
3. **How to restore:** Roll back to deployment `d148b0a2-354b-41cb-8ace-5b75a71d2521` via:
   ```sh
   npx wrangler rollback d148b0a2-354b-41cb-8ace-5b75a71d2521 --config wrangler.platform.jsonc --env production
   ```
   or set `MAINTENANCE_MODE = "false"` and deploy the verified stabilization release.

### Option C — Partial Restriction (Keep `/` Landing Page Live, Gate `/editor`, `/dashboard`, `/signin`, `/plugins`, `/api/*`)

Same as Option B, except `/`, `/privacy`, `/terms`, and `/security` remain accessible with a banner noting that the web app is temporarily offline for core stabilization, while all app routes and `/api/*` return HTTP 503.

---

## 4. Approval Requested

Please confirm which option (**A**, **B**, or **C**) you want executed:

- If **Option A**, you can apply it directly in the Cloudflare Zero Trust dashboard (recommended, zero production deploy).
- If **Option B** or **Option C**, reply with explicit approval to deploy the minimal maintenance gate to `likha-web` (`web.getlikha.com`).
