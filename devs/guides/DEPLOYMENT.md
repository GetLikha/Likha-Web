# Deployment and service setup

## Current status

Likha Web supports two deployment modes from the same build (`dist/vibe/`):

1. **Local Edition (static hosting, e.g. Cloudflare Pages):** Ready today with zero backend configuration. Projects and 20-version recovery history stay in browser-local IndexedDB.
2. **Cloud Workspace Edition (Cloudflare Worker + D1 + Google OIDC / Brevo OTP):** Implemented in `server/vibe/` and verified with 24 automated `workerd` + D1 integration tests, awaiting operator provisioning. Follow [`PLATFORM-SETUP.md`](PLATFORM-SETUP.md) and [`MAINTENANCE.md`](../MAINTENANCE.md) before enabling hosted accounts.

No production provider resources have been provisioned automatically, and no credentials are stored in this repository. The retained upstream Docker/Express deployment is not the Likha Web multi-user production architecture.

## GitHub fork

The fork exists at **https://github.com/Asensado/Silex-Vibe** and its upstream parent was verified as `silexlabs/Silex`. The checkout's `origin` points to that fork; `upstream` remains the original Silex repository. GitHub authentication was verified with network access. A network-restricted execution can report a misleading authentication failure; check on the host before replacing credentials.

The Vibe implementation and current README/screenshots are published on the fork's `main` branch. On 2026-11-29, the fork owner explicitly authorized publication without waiting for manual review. This is source publication, not evidence of human acceptance testing or a cloud deployment. Future upstream contributions still follow the upstream contribution policy.

For subsequent source updates, verify the destination and use a normal, non-forced push from your working branch:

```sh
git remote -v
git push -u origin codex/foundation
```

Do not blindly replace an existing origin or push to upstream. For a fresh installation without a fork, authenticate with `gh auth login --hostname github.com --web`, then create it using `gh repo fork silexlabs/Silex --fork-name Silex-Vibe --clone=false --remote=false`. No tokens belong in chat or repository files.

The fork has [foundation](https://github.com/Asensado/Silex-Vibe/milestone/1) and [secure platform](https://github.com/Asensado/Silex-Vibe/milestone/2) milestones, plus a [designer issue](https://github.com/Asensado/Silex-Vibe/issues/1). The local foundation is published; no production deployment or upstream pull request is claimed.

## Cloudflare editor redirect fix

Use release `v0.1.0-alpha.2` or later. The first alpha included an unnecessary `/editor /editor.html 200` rule that conflicts with Pages HTML canonicalization and redirects `/editor` to itself. The replacement relies on native Pages route matching. In the existing Pages project, create a new **Production** deployment and upload the complete replacement web ZIP. No project deletion or account change is needed.

## Compiled alpha download

The `v0.1.0-alpha.2` GitHub release includes `silex-vibe-v0.1.0-alpha.2-web.zip`, containing the built application at the archive root, and `SHA256SUMS.txt`. This is ready for a static host; GitHub's automatic Source code ZIP is the source checkout and requires building.

For a first preview without build settings: create a Cloudflare Pages Direct Upload project, choose the compiled web ZIP, and deploy. The ZIP includes `_headers` and `_redirects`. Direct Upload does not automatically publish GitHub pushes; upload later builds, configure CI deployment, or create a separate Git-integrated project later. No provider deployment is claimed by this documentation.

## Static Cloudflare Pages preview

After account access is established and reviewed:

1. Build locally using Node 24/pnpm 10.34.4; run the documented checks.
2. Use an existing Cloudflare **Free** account and Pages project. Review account billing first. Do not enable Workers Paid, R2 or automatic paid services.
3. Either connect the fork (build command `pnpm build`, output `dist/vibe`) with Node 24 configured, or upload an already-built `dist/vibe` through the provider's supported direct-upload workflow.
4. Preserve `_headers` and `_redirects` (Pages natively serves `editor.html` at `/editor`; do not add an HTML rewrite). The static dev server's security headers and Pages headers are intentionally consistent. HTTPS must be used in production.
5. Restrict preview access with an existing approved access solution if required; this source has no invitation gate. Do not describe a publicly accessible local editor as an authenticated beta.
6. Verify the provider's deployment result and URL, then exercise actual saving, imports, preview and exports on that exact origin. Browser-local projects do not automatically move between localhost and hosted origins.
7. Publish corresponding source for the exact deployed version with its lockfile/build instructions and an obvious source link. The alpha homepage and editor link to the corresponding Vibe release tag and preserve upstream attribution; update these links for subsequent release tags.

This is a deployment procedure, not evidence of an executed deployment. No Cloudflare binding IDs or production domains have been invented.

## Verified infrastructure constraints

Official documentation checked 2026-11-29; check again before provisioning. Figures describe service plans, not this account's available remaining quota.

| Service | Documented free allowance/constraint | Design consequence |
| --- | --- | --- |
| [Workers](https://developers.cloudflare.com/workers/platform/limits/) | 100,000 requests/day, 10 ms CPU/request, 128 MB isolate memory | Browser/Actions builds; small authenticated APIs; no Express/filesystem assumptions |
| [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) | 5 million rows read/day, 100,000 written/day, 5 GB total storage | Index tenant queries; avoid per-keystroke saves and provider polling |
| [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) | 500 MB/database on Free, 2 MB maximum string/BLOB/row; seven-day Time Travel | Separate metadata from large assets; independent backups |
| [Pages](https://developers.cloudflare.com/pages/platform/limits/) | 500 builds/month, one build at a time, 20-minute timeout | Bundle builds; prefer explicit preview releases |
| [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Standard public-repository hosted runners remain free; larger/private runners and stored artifacts may incur charges | Use public source with standard Ubuntu runner, no unnecessary artifacts or caches |
| [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | 1 GB published site, 100 GB/month soft bandwidth, 10-minute deployment timeout; restrictions on commercial transaction/SaaS use | Explain destination restrictions; offer another provider when unsuitable |
| [R2](https://developers.cloudflare.com/r2/pricing/) | Free allowance exists, but usage above it is billed | Not activated. A free allowance is not a spending cap; get approval before enabling billing/overage exposure |
| [Brevo API](https://developers.brevo.com/docs/api-limits) | Per-endpoint API request limits are distinct from account email-send quotas | Use quota reservation and cooldowns; read actual plan before enabling delivery |

Brevo's pricing page did not expose a usable email-plan table through the research tool. A commonly cited daily allowance is deliberately not treated as a verified current account limit. Read the account's transactional allowance before configuring any quota. Initial policies should warn at 50% and cap nonessential usage at 80%, aligned with provider reset periods; these server-side counters are planned, not implemented.

## Backend integration prerequisites (future releases)

The following are implementation acceptance steps, not commands that work against 0.1.0.

**D1:** create a development database only after a Worker schema and migration system exists. Bind it through checked-in configuration with non-secret IDs. Use prepared statements and `(owner_id, project_id)` ownership indexes. Test foreign-tenant reads/writes, atomic revision updates and invitation redemption. Back up before migrations; verify restore against staging. Large projects must not exceed D1 row limits.

**R2:** do not enable it without explicit approval of billing/overage exposure. First implement content validation, ownership scoping, signed upload limits, conservative operation/storage quotas, deletion/retention rules and a no-R2 deployment option.

**Brevo:** create a verified sender/domain and narrowly scoped API access through provider controls. Store the key only in Worker secret storage. Configure sender DNS using the provider's actual SPF/DKIM instructions; create DMARC with the domain owner's approval, avoiding duplicate SPF records. Implement random single-use passcodes, hashed challenge storage, expiry, attempts, cooldowns, per-email/IP/global reservations and generic anti-enumeration responses. Verify delivery in a non-production account; record failures without logging codes. No email templates or login API are yet connected.

**Google OAuth:** register an application with exact HTTPS redirect URIs only after callback routes exist. Use state, nonce and PKCE where appropriate; verify issuer/audience/signature and verified email. Require ownership proof for identity linking. Apply the same server invitation and approval policy as email login. Keep secrets in Worker secret storage.

**GitHub publishing:** prefer a GitHub App with access only to selected repositories. Define callback/state validation and encrypted expiring credentials before connecting users. Generate portable static output and a Pages deployment workflow. Track real provider run/deployment IDs and handle revoked authorization. Do not request access to unrelated repositories.

**Cloudflare publishing:** prefer a supported authorization flow if available for the intended integration; otherwise use a narrowly scoped Pages token for the user's selected account/project. Never request a global API key. Enforce origin, ownership, credential encryption and operation quotas server-side. Confirm deployment completion through provider responses, not elapsed time.

**Initial administrator/invitations:** there is no admin bootstrap command in this release. Before creating one, design a one-time out-of-band bootstrap protected against races, secure sessions and fresh step-up verification. Invitation creation/revocation must hash stored codes, atomically reserve limited uses, support expiry/email restrictions and leave sanitized audit events. `/asensado/admin` alone provides no security.

## Updates, rollback and backups

For the local edition: export project JSON outside the browser, keep the old source commit, install the reviewed lockfile, build, and exercise importing those backups before replacing a deployed static version. Unknown future schema versions must not be downgraded silently. Use the provider's existing deployment rollback mechanism only after confirming the target version. Static rollback does not restore deleted IndexedDB data.

For the future hosted platform: database and asset backups must be independent of release artifacts; prove a restore before production migrations. Use expand/contract schema changes and matching versioned source releases. Rotate Worker secrets and integration encryption keys through provider controls, preserving a bounded key-decryption window and re-encrypting records. Revoke provider tokens on disconnect or compromise. Never store them in this repository or a frontend environment variable.
