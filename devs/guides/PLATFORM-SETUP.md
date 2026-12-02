# Cloud platform setup (Frozen Until Phase 9)

> [!NOTE]
> **Core Stabilization Freeze:** Cloud workspaces, multi-user collaboration (`0002_collaboration.sql`, `CollabRoom` Durable Object), organizations, GitHub OAuth, and direct publishing (`0003_orgs_and_publishing.sql`) are **Automated-test verified** in code (`28 / 28` Miniflare tests) but **frozen from new feature work** while Phases 1–7 stabilize the core browser editor. Production Worker `likha-web` (`https://web.getlikha.com`, D1 `likha-web-prod`) is configured in `wrangler.platform.jsonc` (`env.production`); see [`devs/audits/OFFLINE-ACCESS-RECORD.md`](../audits/OFFLINE-ACCESS-RECORD.md) for temporary access restriction procedures.

This edition adds a Worker/D1 backend to the visual builder. An independent production security review, broader device checks, real provider verification, and Cloudflare free-tier usage guardrails (70/75/80% ceiling) remain required before reopening public hosted accounts in Phase 9.

**Additional secrets required beyond `platform.env.example` when M3/M4 routes are enabled:** `SEAL_KEY` (32+ byte random key for AES-GCM encryption of OAuth/publishing provider tokens in `provider_connections`). All three D1 migrations (`0001_platform.sql`, `0002_collaboration.sql`, `0003_orgs_and_publishing.sql`) apply via `wrangler d1 migrations apply`.

## Choose the edition

- **Static Pages:** upload the release's web ZIP to the existing Pages project. `/`, `/dashboard`, `/editor` and `/signin` work, but projects remain browser-local. `/signin` explains that account services are unavailable. No secrets or database are needed.
- **Cloud platform:** deploy `wrangler.platform.jsonc`. One Worker serves the same static assets plus `/api/*`, with a D1 binding. Keeping the API and app on the same HTTPS origin avoids cross-site session cookies and broad CORS access. A static drag-and-drop Pages upload does not deploy this backend.

The existing Pages project can remain available. These are deployment options for the builder; publishing a user's finished website to Pages is a separate integration.

## Free-tier scope

Use an existing **Workers Free** account. This source does not enable Workers Paid, R2, paid queues, or a subscription. D1 is available on Free; its documented limits include five million rows read and 100,000 rows written per day and 5 GB total storage. Those are provider plan figures, not this account's remaining capacity. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).

The application deliberately starts smaller:

| Application budget | Default / hard ceiling in this alpha |
| --- | --- |
| Registered accounts | 20 total, including the administrator |
| Sites per account | 3 default; configurable downwards or up to 5 |
| Cloud project document | 512 KiB |
| Cloud versions | Latest 10 saved versions/site |
| Aggregate project snapshot payloads | 64 MiB; excludes database/index overhead |
| Global project saves | 500/day; also 120/hour/account |
| Email delivery reservations | 50/day maximum, configurable lower |
| Email start attempts | 500/day globally, plus address/IP cooldowns |
| Google authorization starts | 300/day globally, plus IP limits |

Cloud autosave is scheduled at most once every thirty seconds while work is dirty; the Save control saves immediately. Application limits return an explicit error rather than silently overwriting or discarding work. Provider limits are enforced independently. Read the actual account dashboards and Brevo allowance before inviting users. These controls are not a claim of unlimited hosting, guaranteed availability under abuse, or a billing cap on a paid account.

Local mode retains its 8 MiB document limit and twenty local recovery versions. Large projects/images need reduction or the forthcoming user-owned storage integration before moving to this bounded cloud edition.

## Local platform development

From the repository root, using Node 24 and pnpm 10.34.4:

```sh
pnpm install --filter @asensado/silex-vibe --frozen-lockfile
pnpm build
pnpm exec wrangler d1 migrations apply silex-vibe-platform --local --config wrangler.platform.jsonc
```

Create a root `.dev.vars` file, which is git-ignored. Set a newly generated random `AUTH_SECRET` and only the providers you intend to exercise. [`platform.env.example`](../../platform.env.example) at the repository root lists variable names; it is not an active secret file. Generate a secret on your own machine:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Never paste that value into chat or commit it. `APP_ORIGIN` is `http://localhost:8787` in the development config. Use exactly that hostname when testing cookies and callbacks.

```sh
pnpm dev:platform
```

Without configured authentication providers the sign-in screen shows setup information. There is no hidden development-login endpoint or production authentication bypass. `pnpm test:platform` uses isolated runtime fixtures and mocked provider HTTP, never real accounts or mail recipients.

## Owner: deploy the cloud edition

All commands below are for the owner to run. The coding agent has not accessed the Cloudflare account.

1. Confirm the selected Cloudflare account is on the intended Free plan. Run `pnpm exec wrangler login` and complete the browser authorization yourself.
2. Create the development/initial platform database:

   ```sh
   pnpm exec wrangler d1 create silex-vibe-platform
   ```

3. Copy the returned real database UUID into `d1_databases[0].database_id` in `wrangler.platform.jsonc`. The all-zero value is an explicit placeholder, not a provisioned resource.
4. Set `ENVIRONMENT` to `production`, `REGISTRATION_MODE` to `invite`, and `BOOTSTRAP_ADMIN_EMAIL` to the exact email you will verify with Google or an email code. Do not use a shared address you do not control.
5. Set `APP_ORIGIN` to the exact HTTPS origin that will serve the Worker app, without a path or trailing slash. For a Workers subdomain it normally has the form `https://silex-vibe-platform.<your-workers-subdomain>.workers.dev`. Obtain the account's real Workers subdomain from its dashboard; do not guess it. Update this value and the OAuth redirect registration if you later move to a custom domain.
6. Apply the checked-in schema to the selected remote database:

   ```sh
   pnpm exec wrangler d1 migrations apply silex-vibe-platform --remote --config wrangler.platform.jsonc
   ```

7. Build and deploy the app:

   ```sh
   pnpm build
   pnpm exec wrangler deploy --config wrangler.platform.jsonc
   ```

8. Add `AUTH_SECRET` through secret storage, pasting the newly generated value only at Wrangler's prompt:

   ```sh
   pnpm exec wrangler secret put AUTH_SECRET --config wrangler.platform.jsonc
   ```

9. Configure Google and/or Brevo as below. Add non-secret configuration to `vars`, keep provider secrets in secret storage, then redeploy after configuration changes. Sign-in remains unavailable until its required secrets exist.
10. Open the returned real HTTPS URL. `/api/config` should return JSON with `mode: "cloud"` and the configured provider booleans. It must not return the homepage or secrets. Visit `/signin`, verify the bootstrap email, and open `/asensado/admin/`. The bootstrap role is assigned server-side only after proof of that email, only when no administrator exists.
11. Create a beta invitation in Administration, copy its private link, and verify with a second account. Verify that neither account can access the other's site IDs. Test actual save/reopen/export and recovery on that exact origin before inviting more people.

Database IDs and public client IDs are configuration, not access credentials. Do not put real secrets in `vars`, the frontend bundle, GitHub issue bodies or URLs. Preserve corresponding source for the exact running version, including non-secret deployment modifications.

## Owner: Google sign-in

1. In your Google Cloud project, configure the Google Auth Platform consent/branding and audience. While testing, add the actual permitted tester accounts. Use the app's real domain and support information.
2. Create an OAuth client of type **Web application**.
3. Register the exact callback:

   ```text
   https://YOUR-APP-ORIGIN/api/auth/google/callback
   ```

   Replace the whole origin with the deployed Worker origin. For local development use `http://localhost:8787/api/auth/google/callback` as a separate allowed redirect where Google's development rules permit it.
4. Set `GOOGLE_CLIENT_ID` in Worker configuration.
5. Store the client secret:

   ```sh
   pnpm exec wrangler secret put GOOGLE_CLIENT_SECRET --config wrangler.platform.jsonc
   ```

6. Redeploy configuration changes and use Continue with Google. The login scope is only `openid email`; it grants no Drive access.
7. If an email already has a passwordless account, sign in with email first and use **Account settings → Link Google sign-in for this email**. The app refuses to attach another login identity to an existing account just because an email string matches.

The authorization code is exchanged on the server. PKCE, a browser-bound single-use state, nonce, issuer, audience, signature, token age/expiry and verified email are checked. The same registration/invitation gate applies to Google. See [Google's web-server OAuth instructions](https://developers.google.com/identity/protocols/oauth2/web-server) and [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

Google console verification requirements depend on the audience and scopes you configure. Real provider authorization has not been claimed from local signed-token mocks.

## Owner: email codes through Brevo

1. Use an existing Brevo account with available transactional-email allowance. Verify the actual free allowance and remaining sends in that account.
2. Verify the sender address/domain. Apply Brevo's actual SPF/DKIM instructions and your domain's DMARC policy without overwriting unrelated DNS records.
3. Set `EMAIL_FROM` to the verified sender in Worker `vars`.
4. Store the transactional API key:

   ```sh
   pnpm exec wrangler secret put BREVO_API_KEY --config wrangler.platform.jsonc
   ```

5. Set `EMAIL_DAILY_LIMIT` at or below the allowance you intend to reserve for this app; the code caps this at fifty. Redeploy configuration changes.
6. Request a code for an approved or invited address. Keep that browser open and enter its eight digits. Codes expire after ten minutes, allow five attempts, and work once. A browser-bound challenge prevents moving a code flow to an unrelated browser.
7. Verify actual delivery, spam placement, resend cooldowns and a provider failure. Unknown/unapproved addresses receive the same generic start response; failed delivery invalidates the challenge rather than leaving a usable code.

The Worker uses the [transactional email API](https://developers.brevo.com/reference/send-transac-email). The key and passcode are never sent to the frontend or application logs. This alpha creates beta invitation links in the admin UI; it does not claim automatic collaboration-invitation email delivery.

## Sessions, recovery and maintenance

Sessions use random opaque tokens with server-side hashes, HttpOnly/Secure host-only cookies on HTTPS, a seven-day expiry, backend approval checks and same-origin/CSRF protection for writes. Up to five sessions are retained/account. Account settings can revoke other devices or sign out. Admin mutations and account deletion require a sign-in within fifteen minutes. The normal user's account-deletion control requires their exact email and cascades their cloud data; the bootstrap administrator is protected from that control.

Restoring a site version writes a new expected-revision snapshot. It does not erase more recent history. Download independent editable backups: local history shares the browser's failure domain, while cloud history shares the database's. Cloud edits that cannot save remain in the open editor; they are not promised as persistent offline cloud drafts. Preserve them through Download editable project before closing or signing in again.

Daily scheduled cleanup removes expired challenges, OAuth states, sessions and rate records, and old expired beta invitations after ninety days. `SIGNIN_DISABLED=true` blocks sign-in and API session use for maintenance; `REGISTRATION_MODE=disabled` closes new registrations while existing approved users can normally sign in. A configured initial bootstrap email is an explicit setup exception when no administrator exists.

For rollback, retain the previous source tag and deployment. Database rollback is separate: back up D1 before schema changes and verify restoration against staging. This is the first platform schema, not a migration of a preexisting hosted service. Never clear a user's IndexedDB or production D1 as troubleshooting.

Rotate secrets through provider storage and revoke affected sessions/integrations if exposed. Rotating `AUTH_SECRET` invalidates pending encrypted OAuth state and old CSRF values; users should restart sign-in/refresh. Private provider credentials for future Drive/publishing will need a versioned key-rotation strategy before those integrations are enabled.

## Verification available without credentials

```sh
pnpm typecheck
pnpm lint
pnpm test --runInBand
pnpm test:platform
pnpm build
pnpm build:platform
pnpm benchmark:bundles
```

`build:platform` is a **dry run** that bundles the Worker; it does not create a deployment or database. Integration checks use actual local workerd/D1 and mocked provider HTTP. They cover cross-account access, CSRF/origin/account switching, concurrent saves, Unicode chunks, history, limits, beta-invite races, expiry/replay/attempts, bad signed-token claims, explicit linking, blocked users, session revocation, fresh admin authorization and confirmed account deletion. They do not establish real provider delivery, cross-device browser support, production capacity or independent security certification.
