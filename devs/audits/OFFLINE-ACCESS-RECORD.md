# Public Application Temporary Access Restriction Record

**Date:** 2026-12-02  
**Tracking Issue:** `#33`  
**Status:** **BLOCKED — MANUAL CLOUDFLARE ZERO TRUST DASHBOARD ACTION REQUIRED**

---

## 1. Deployment Identification & Live Probe (2026-12-02)

| Property | Value |
| :--- | :--- |
| **Application Hostname** | `https://web.getlikha.com` (Cloudflare Custom Domain route) |
| **Cloudflare Worker** | `likha-web` (`env.production` in `wrangler.platform.jsonc`) — **preserve untouched** |
| **Cloudflare Account** | `Gab.a.buena@gmail.com's Account` (`7b9cd1ca217c6f0978828ffd02dfa5af`) |
| **Production D1 Database** | `likha-web-prod` (`f3d1c3da-4947-4493-8a35-e03a672dae2f`) — **preserve untouched** |
| **Durable Object Binding** | `COLLAB_ROOM` (`CollabRoom`) — **preserve untouched** |
| **Latest Live Deployment** | `d148b0a2-354b-41cb-8ace-5b75a71d2521` (2026-12-02T05:10:43.773Z) |
| **Separate Marketing Website** | `https://getlikha.com` — **separate service; must remain publicly accessible** |

### Verified Public Reachability Before Access Gate (2026-12-02T06:34Z)
- `HEAD https://getlikha.com` → `HTTP/2 200` (public marketing site — healthy).
- `HEAD https://web.getlikha.com` → `HTTP/2 200` (**publicly accessible — NOT yet restricted**).
- `HEAD https://web.getlikha.com/api/config` → `HTTP/2 405` JSON from Worker (**API routes publicly reachable — NOT yet restricted**).

---

## 2. Why This Step Could Not Be Automated From CLI

`wrangler whoami` confirms the local OAuth token (`gabriel.buena@getlikha.com`) only holds Workers/D1/Pages/Zone-read scopes and **does not include Cloudflare Zero Trust Access (`access:write`) permissions**, and no Cloudflare Zero Trust API token is configured in the environment.

Per project policy:
- No maintenance Worker was deployed as a workaround.
- No DNS records, Worker deployments, or D1 tables were altered.

---

## 3. Exact Manual Configuration Instructions (Cloudflare Zero Trust Access)

Perform these steps in the Cloudflare Dashboard for account `Gab.a.buena@gmail.com's Account` (`7b9cd1ca217c6f0978828ffd02dfa5af`):

1. Open **Cloudflare Dashboard → Zero Trust → Access → Applications**.
2. Check whether any existing Access application targets `web.getlikha.com` or `*.getlikha.com` (ensure no conflicting Bypass policy exists).
3. Click **Add an application → Self-hosted**.
4. Configure **Application**:
   - **Application name:** `Likha Web (Core Stabilization Gate)`
   - **Session Duration:** `24 hours` (or shorter)
   - **Application domain:**
     - Subdomain: `web`
     - Domain: `getlikha.com`
     - **Path:** leave **blank** (this protects `web.getlikha.com` AND all subpaths: `/`, `/editor`, `/dashboard`, `/signin`, `/plugins`, `/asensado/admin`, `/api/*`, and all static assets under `/*`).
   - Do **not** add `getlikha.com` or `www.getlikha.com` to this application.
5. Configure **Policy**:
   - **Policy name:** `Authorized Likha Maintainers Only`
   - **Action:** `Allow`
   - **Include rule:** `Emails` → add **only** authorized owner/tester email(s) (e.g., `gabriel.buena@getlikha.com`).
   - Ensure there is **no** `Bypass` or `Everyone` rule.
6. Ensure **One-Time PIN** (or your configured IdP) is enabled under **Zero Trust → Settings → Authentication → Login methods**.
7. Save the application.

---

## 4. Required Unauthenticated Verification Checklist

After saving the Access application, run the following checks from an **unauthenticated terminal / incognito browser** and record results here before marking `#33` complete:

```sh
# 1. All web.getlikha.com routes MUST redirect (302) to *.cloudflareaccess.com
for path in "/" "/editor" "/dashboard" "/signin" "/plugins" "/asensado/admin" "/api/config" "/api/projects" "/js/editor.js"; do
  echo "=== $path ==="
  curl -sI -m 8 "https://web.getlikha.com${path}" | grep -iE '^(HTTP/|location:)'
done

# 2. Marketing site MUST remain publicly accessible (HTTP 200)
curl -sI -m 8 "https://getlikha.com" | head -n 5
```

| Verification Target | Expected Result | Observed Result | Verified? |
| :--- | :--- | :--- | :---: |
| `https://web.getlikha.com/` | `302` → Cloudflare Access login | Pending owner dashboard setup | No |
| `https://web.getlikha.com/editor` | `302` → Cloudflare Access login | Pending owner dashboard setup | No |
| `https://web.getlikha.com/dashboard` | `302` → Cloudflare Access login | Pending owner dashboard setup | No |
| `https://web.getlikha.com/signin` | `302` → Cloudflare Access login | Pending owner dashboard setup | No |
| `https://web.getlikha.com/plugins` | `302` → Cloudflare Access login | Pending owner dashboard setup | No |
| `https://web.getlikha.com/api/config` | `302` → Cloudflare Access login | Pending owner dashboard setup | No |
| `https://web.getlikha.com/api/projects` | `302` → Cloudflare Access login | Pending owner dashboard setup | No |
| `https://getlikha.com/` | `200 OK` (publicly accessible) | `200 OK` (2026-12-02T06:34Z) | Pre-check only |
| Worker `likha-web` & D1 `likha-web-prod` | Intact, unmodified | Intact (`d148b0a2-354b-41cb-8ace-5b75a71d2521`) | Yes |

---

## 5. Restoration Instructions

When Phase 7 Core Beta is ready to reopen `https://web.getlikha.com`:
1. Open **Cloudflare Dashboard → Zero Trust → Access → Applications**.
2. Locate `Likha Web (Core Stabilization Gate)` (`web.getlikha.com`).
3. Remove or disable the Access application.
4. Verify `https://web.getlikha.com/` returns `HTTP 200` and `/api/config` returns the expected JSON payload.
