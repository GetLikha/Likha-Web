# Likha Web Maintenance & Sustainment Runbook

This runbook is for human engineers operating, patching, upgrading, and debugging **Likha Web** in local and Cloudflare production environments.

---

## 1. Patching & Hotfixes

### Diagnosing & Isolating Regressions
1. Reproduce the issue locally on a clean branch:
   ```sh
   npm run build && npm start
   ```
   Open `http://127.0.0.1:6805` (or `npm run dev:platform` on `http://localhost:8787` for Cloud Edition).
2. Run the targeted test suite first to isolate the regression:
   ```sh
   npx jest editor/vibe/project-format.test.ts --runInBand
   npm run test:platform
   ```
3. Before shipping any fix, run the full verification gate:
   ```sh
   npm run security:secrets
   npm run typecheck
   npm run lint
   npm test -- --runInBand
   npm run test:platform
   npm run build
   npm run build:platform
   ```

### Shipping an Urgent Hotfix & Safe Rollback
1. Branch from the active release branch: `git checkout -b hotfix/<short-description>`.
2. Keep the diff minimal and add a regression test covering the exact failure mode.
3. Deploy the Worker (`npx wrangler deploy --config wrangler.platform.jsonc --env production`) only after CI passes and explicit owner approval is granted.
4. **Immediate rollback (Cloudflare Worker):**
   ```sh
   npx wrangler deployments list --config wrangler.platform.jsonc --env production
   npx wrangler rollback <deployment-id> --config wrangler.platform.jsonc --env production
   ```
   Cloudflare keeps previous Worker versions ready for instant rollback without touching D1 data (`likha-web-prod`).

### Temporary Public Access Restriction (Maintenance / Stabilization)
See [`devs/audits/OFFLINE-ACCESS-RECORD.md`](audits/OFFLINE-ACCESS-RECORD.md) for the live `likha-web` (`https://web.getlikha.com`) deployment record and reversible offline/restore procedures (Cloudflare Zero Trust Access or `MAINTENANCE_MODE` HTTP 503 gate) that preserve D1 data, DNS, and `https://getlikha.com`.

---

## 2. Dependencies & Cloudflare D1 Migrations

### Upgrading npm / pnpm Dependencies Safely
1. Prefer targeted patch/minor upgrades over blanket major jumps, especially for `grapesjs`, `dompurify`, `fflate`, and `jose`.
2. After updating `package.json` / `pnpm-lock.yaml`, run:
   ```sh
   pnpm audit --prod --audit-level=moderate
   npm run typecheck && npm run lint && npm test -- --runInBand && npm run test:platform
   npm run build && npm run benchmark:bundles
   ```
3. Check `devs/benchmarks/vibe-bundle.json` to ensure no unexpected bundle size bloat was introduced.

### Testing & Applying D1 Schema Migrations
All D1 migrations live in `server/vibe/migrations/` (`0001_platform.sql`, `0002_collaboration.sql`, `0003_orgs_and_publishing.sql`).
1. **Always write additive, backward-compatible migrations** (`ALTER TABLE ... ADD COLUMN` with defaults or new tables/indexes) so a Worker rollback does not break against the new schema.
2. **Test locally first** using Miniflare / Wrangler local D1:
   ```sh
   npx wrangler d1 migrations apply silex-vibe-platform --local --config wrangler.platform.jsonc
   npm run test:platform
   ```
3. **Export a D1 backup before any production migration:**
   ```sh
   npx wrangler d1 export likha-web-prod --remote --config wrangler.platform.jsonc --env production --output backup-$(date +%Y%m%d-%H%M).sql
   ```
4. **Apply to staging, then production** (requires explicit operator approval):
   ```sh
   npx wrangler d1 migrations apply likha-web-prod --remote --config wrangler.platform.jsonc --env production
   ```
5. **Reverting a failed migration:** D1 migrations are forward-only. If a migration fails or misbehaves, roll back the Worker deployment first, then apply a corrective forward migration (or restore from the pre-migration SQL export if destructive damage occurred).

---

## 3. Environments, Secrets & Deployment

- **Configuration template:** [`platform.env.example`](../platform.env.example) at the repository root lists every variable and secret required by the Worker.
- **Local development:** Copy `platform.env.example` to `.dev.vars` (git-ignored) and generate a local `AUTH_SECRET`:
  ```sh
  node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
  ```
- **Production secrets:** Store `AUTH_SECRET`, `SEAL_KEY`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`, and `BREVO_API_KEY` exclusively via:
  ```sh
  npx wrangler secret put AUTH_SECRET --config wrangler.platform.jsonc --env production
  ```
  Never commit real secrets to `wrangler.platform.jsonc`, `.env*`, or source files (`npm run security:secrets` enforces this in CI).
- **Staging vs. Production:** Use distinct D1 databases, distinct `APP_ORIGIN` values (exact HTTPS origin, no trailing slash — production is `https://web.getlikha.com`), and separate OAuth redirect URIs (`https://<origin>/api/auth/google/callback`, `https://<origin>/api/auth/github/callback`).

---

## 4. Troubleshooting & Logs

### Where Logs Live
- **Live Worker logs:** `npx wrangler tail --config wrangler.platform.jsonc`
- **Security events:** `server/vibe/index.ts` emits structured JSON logs (`{"event":"security","status":401|403|429|500,"method":"...","path":"...","reason":"...","ts":"..."}`) for auth/CSRF/rate-limit/server errors while deliberately scrubbing cookies, tokens, email addresses, and passcodes.
- **Sandbox / CI Wrangler logs:** When running `wrangler` in read-only home environments, redirect its config/log directory:
  ```sh
  XDG_CONFIG_HOME=/tmp/wrangler-cfg WRANGLER_LOG_PATH=/tmp/wrangler-logs npm run build:platform
  ```

### Common Failure Modes & Fixes
| Symptom | Root Cause | Resolution |
| :--- | :--- | :--- |
| `/api/*` returns `503 APP_ORIGIN must be configured` | `APP_ORIGIN` is missing, has a trailing slash, or uses `http://` when `ENVIRONMENT !== 'development'` | Set `APP_ORIGIN` to the exact origin (e.g. `https://web.getlikha.com`) in `wrangler.platform.jsonc` / Worker vars. |
| Redirect loop between `/dashboard` and `/signin` | Cookie domain/HTTPS mismatch (`__Host-` prefix requires `https://` and `Path=/`) or `APP_ORIGIN` differs from browser URL | Verify `APP_ORIGIN` exactly matches the URL in the browser address bar. |
| Canvas misaligned or clipped after panel toggle / device switch | CSS grid transition settled after `editor.refresh()` | Check `fitCanvas()` in `editor/vibe/index.ts` (uses double-rAF `editor.Canvas.fitViewport({ ignoreHeight: true, gap: 16 })`). |
| CSS plugin import rejected with "cannot contain `</style>`, `@import`..." | Plugin contains `@import`, `behavior:`, `expression()`, or `</style>` blocked by `editor/vibe/shared/security.ts` | Inline any `@import` rules and remove legacy IE expressions before re-importing. |
| Cloud project save returns `409 Conflict` | Another tab saved a newer revision, or workspace/storage quota (`512 KiB` per site / `64 MiB` total) was reached | Export an editable `.likha.json` backup immediately, then reload the latest revision or prune unused embedded images. |
| `403` on `/api/admin/*` or `DELETE /api/account` | Session is older than 15 minutes (`requireFresh`) or user is not `role === 'admin'` | Sign out and sign back in to refresh `authenticated_at`. |
