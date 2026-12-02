/**
 * @fileoverview Single source of truth for Likha Web structured error codes
 * (`LW-<DOMAIN>-<NNN>`), unique support reference IDs (`REF-XXXXXX`), and
 * secret-scrubbed tech-support diagnostic formatting.
 *
 * Intentionally DOM-free so both the browser (`editor/vibe/`) and the
 * Cloudflare Worker (`server/vibe/`) share identical error definitions without
 * drift or circular dependencies.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

/** Structured Likha Web error code taxonomy across 8 operational domains. */
export type LikhaErrorCode =
  // Auth, sessions, CSRF, OAuth, rate limits, beta invites
  | 'LW-AUTH-101' // Session expired or missing
  | 'LW-AUTH-102' // Origin or CSRF check rejected
  | 'LW-AUTH-103' // Rate limit reached (429)
  | 'LW-AUTH-104' // Fresh sign-in (<= 15m) required
  | 'LW-AUTH-105' // Beta invitation invalid or required
  | 'LW-AUTH-106' // OAuth provider verification failed
  | 'LW-AUTH-107' // Account blocked, conflict, or admin required
  // Projects, persistence, concurrency, quotas, validation
  | 'LW-PROJ-201' // Revision conflict (409)
  | 'LW-PROJ-202' // Project or version not found (404)
  | 'LW-PROJ-203' // Insufficient project permission (403)
  | 'LW-PROJ-204' // Payload size or complexity limit exceeded (413/400)
  | 'LW-PROJ-205' // Unsafe HTML, CSS, or URL rejected (400)
  | 'LW-PROJ-206' // Workspace site count or storage quota reached
  // Organizations & live collaboration
  | 'LW-ORG-301'  // Organization or member not found
  | 'LW-ORG-302'  // Organization permission denied
  | 'LW-ORG-303'  // Organization or collaboration invite invalid/expired/used
  | 'LW-ORG-304'  // Collaboration room full or access revoked
  // Direct publishing & provider connections
  | 'LW-PUB-401'  // GitHub or Cloudflare Pages account not connected
  | 'LW-PUB-402'  // Unsafe publish file path, JS payload, or base64 error
  | 'LW-PUB-403'  // GitHub API error or timeout
  | 'LW-PUB-404'  // Cloudflare Pages API error or timeout
  | 'LW-PUB-405'  // Invalid publish target, branch ref, or custom domain
  // Format connectors & asset uploads
  | 'LW-CONN-501' // Corrupt or unreadable JSON / ZIP archive
  | 'LW-CONN-502' // Unsupported Silex / GrapesJS / Penpot structure
  | 'LW-CONN-503' // Asset / image upload validation failed
  // AI website assistant connector
  | 'LW-AI-601'   // Chrome Built-in AI (Gemini Nano) unavailable & no fallback linked
  | 'LW-AI-602'   // Missing BYOK API key for selected AI provider
  | 'LW-AI-603'   // AI provider HTTP or timeout failure
  | 'LW-AI-604'   // AI output empty or stripped by HTML/CSS sanitizer
  // Network & system
  | 'LW-NET-701'  // Workspace API unreachable or offline
  | 'LW-NET-702'  // Workspace API returned unexpected non-JSON response
  | 'LW-SYS-901'  // Platform or feature not configured (503)
  | 'LW-SYS-999'  // Unexpected internal or client error (500)

export type LikhaSurface = 'editor' | 'dashboard' | 'plugins' | 'signin' | 'admin' | 'worker'

export interface ErrorCatalogEntry {
  domain: string
  defaultStatus: number
  hint: string
}

/** Authoritative catalog mapping every `LW-*` code to its domain and user-facing recovery hint. */
export const ERROR_CATALOG: Readonly<Record<LikhaErrorCode, ErrorCatalogEntry>> = {
  'LW-AUTH-101': { domain: 'Authentication', defaultStatus: 401, hint: 'Sign in again in another tab; download a local backup before refreshing.' },
  'LW-AUTH-102': { domain: 'Security / CSRF', defaultStatus: 403, hint: 'Refresh the page so your security token stays in sync, then retry.' },
  'LW-AUTH-103': { domain: 'Rate Limit', defaultStatus: 429, hint: 'Wait a minute before retrying this action.' },
  'LW-AUTH-104': { domain: 'Fresh Sign-In', defaultStatus: 403, hint: 'Sign in again to confirm your identity (valid for 15 minutes).' },
  'LW-AUTH-105': { domain: 'Beta Invitation', defaultStatus: 403, hint: 'Verify your invitation link or request a new beta code from the operator.' },
  'LW-AUTH-106': { domain: 'OAuth Sign-In', defaultStatus: 400, hint: 'Start the OAuth sign-in again in the same browser window.' },
  'LW-AUTH-107': { domain: 'Account Access', defaultStatus: 403, hint: 'Confirm you are signed in to the right account and have required permissions.' },
  'LW-PROJ-201': { domain: 'Sync Conflict', defaultStatus: 409, hint: 'Download a backup of your edits, then reload the latest site revision.' },
  'LW-PROJ-202': { domain: 'Project Lookup', defaultStatus: 404, hint: 'Check that the site still exists and you have access to its workspace.' },
  'LW-PROJ-203': { domain: 'Project Permissions', defaultStatus: 403, hint: 'Ask the site or organization owner for Editor or Admin permissions.' },
  'LW-PROJ-204': { domain: 'Project Size', defaultStatus: 413, hint: 'Reduce embedded image sizes or split large content into multiple pages.' },
  'LW-PROJ-205': { domain: 'Content Safety', defaultStatus: 400, hint: 'Remove executable scripts, inline event handlers, or unsafe URLs and retry.' },
  'LW-PROJ-206': { domain: 'Workspace Quota', defaultStatus: 409, hint: 'Delete unused sites or export backups to stay within free-tier limits.' },
  'LW-ORG-301': { domain: 'Organizations', defaultStatus: 404, hint: 'Switch to a valid organization workspace from the dashboard.' },
  'LW-ORG-302': { domain: 'Organization Permissions', defaultStatus: 403, hint: 'Ask an organization owner or admin to grant the required permission.' },
  'LW-ORG-303': { domain: 'Invitations', defaultStatus: 403, hint: 'Request a fresh invitation link; single-use links expire after acceptance.' },
  'LW-ORG-304': { domain: 'Live Collaboration', defaultStatus: 503, hint: 'Reconnect or confirm you still have access to this collaborative site.' },
  'LW-PUB-401': { domain: 'Publishing Auth', defaultStatus: 400, hint: 'Connect your GitHub or Cloudflare Pages account in Dashboard → Account settings.' },
  'LW-PUB-402': { domain: 'Publish Validation', defaultStatus: 400, hint: 'Ensure exported site files contain only supported static HTML, CSS, and raster assets.' },
  'LW-PUB-403': { domain: 'GitHub Publishing', defaultStatus: 502, hint: 'Check GitHub status and repository permissions, then retry publishing.' },
  'LW-PUB-404': { domain: 'Cloudflare Pages', defaultStatus: 502, hint: 'Verify your Cloudflare Pages project name and API token permissions, then retry.' },
  'LW-PUB-405': { domain: 'Publish Target', defaultStatus: 400, hint: 'Provide a valid repository, branch name, project slug, or public custom domain.' },
  'LW-CONN-501': { domain: 'Connector File', defaultStatus: 400, hint: 'Confirm the file is an uncorrupted JSON or .penpot ZIP export.' },
  'LW-CONN-502': { domain: 'Connector Format', defaultStatus: 400, hint: 'Export a single-file project with embedded pages before importing.' },
  'LW-CONN-503': { domain: 'Asset Upload', defaultStatus: 400, hint: 'Use a PNG, JPEG, WebP, or GIF image smaller than 1 MiB and 24 megapixels.' },
  'LW-AI-601': { domain: 'Local AI', defaultStatus: 503, hint: 'Use Chrome with Built-in AI enabled, or link Ollama / a BYOK API key in Dashboard → Plugins.' },
  'LW-AI-602': { domain: 'AI Credentials', defaultStatus: 400, hint: 'Add your API key for the selected AI provider in Dashboard → Plugins.' },
  'LW-AI-603': { domain: 'AI Provider', defaultStatus: 502, hint: 'Verify your network connection, Ollama endpoint, or API quota and retry.' },
  'LW-AI-604': { domain: 'AI Sanitizer', defaultStatus: 400, hint: 'Rephrase your prompt to ask for standard HTML and CSS without scripts.' },
  'LW-NET-701': { domain: 'Network', defaultStatus: 0, hint: 'Check your internet connection and keep this tab open until connectivity returns.' },
  'LW-NET-702': { domain: 'Network Response', defaultStatus: 502, hint: 'The workspace service returned an unexpected response. Retry in a moment.' },
  'LW-SYS-901': { domain: 'Service Configuration', defaultStatus: 503, hint: 'This cloud feature is not configured on the current deployment.' },
  'LW-SYS-999': { domain: 'Unexpected Error', defaultStatus: 500, hint: 'Copy the support diagnostic details below and share them with Likha support.' },
}

export interface LikhaErrorDetails {
  errorCode: LikhaErrorCode
  refId: string
  message: string
  httpStatus?: number
  surface: LikhaSurface
  action?: string
  timestamp: string
  appVersion?: string
  mode?: string
  theme?: string
  browser?: string
  hint: string
}

/**
 * Structured error carrying a canonical `LW-*` error code and `REF-XXXXXX`
 * support correlation ID for consistent UI display and debugging.
 */
export class LikhaError extends Error {
  readonly errorCode: LikhaErrorCode
  readonly refId: string
  readonly httpStatus?: number

  constructor(
    message: string,
    errorCode: LikhaErrorCode = 'LW-SYS-999',
    options: { refId?: string; httpStatus?: number } = {},
  ) {
    super(message)
    this.name = 'LikhaError'
    this.errorCode = isLikhaErrorCode(errorCode) ? errorCode : 'LW-SYS-999'
    this.refId = options.refId && /^REF-[A-Z0-9]{6,12}$/.test(options.refId) ? options.refId : createSupportRef()
    this.httpStatus = options.httpStatus
  }
}

const REF_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

/** Generates a short, human-readable support reference ID (e.g. `REF-8F2K9A`). */
export function createSupportRef(): string {
  const bytes = new Uint8Array(6)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  let out = 'REF-'
  for (let i = 0; i < bytes.length; i++) out += REF_ALPHABET[bytes[i] % REF_ALPHABET.length]
  return out
}

/** Type guard checking whether a string is a registered `LW-*` error code. */
export function isLikhaErrorCode(value: unknown): value is LikhaErrorCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ERROR_CATALOG, value)
}

/**
 * Deterministically infers the most specific `LW-*` error code from an HTTP
 * status, error message, and optional API path when an explicit code wasn't set.
 */
export function inferErrorCode(status: number, message: string, path = ''): LikhaErrorCode {
  const msg = message.toLowerCase()
  const p = path.toLowerCase()

  if (status === 429 || /rate|usage limit|try again later/.test(msg)) return 'LW-AUTH-103'
  if (status === 401 || /session expired|sign in to open|active account changed/.test(msg)) return 'LW-AUTH-101'
  if (/csrf|refresh this page|different site origin|cross-site|must come from/.test(msg)) return 'LW-AUTH-102'
  if (/fresh sign-in|fifteen minutes/.test(msg)) return 'LW-AUTH-104'
  if (/beta|available invitation|registration is currently closed/.test(msg)) return 'LW-AUTH-105'
  if (/oauth|google|github authorization/.test(msg) || p.includes('/api/auth/google') || p.includes('/api/auth/github')) return 'LW-AUTH-106'
  if (/administrator access|cannot sign in|blocked|linking another sign-in/.test(msg)) return 'LW-AUTH-107'

  if (/gemini nano|built-in ai/.test(msg)) return 'LW-AI-601'
  if (/api key.*plugins|link your .* api key/.test(msg)) return 'LW-AI-602'
  if (/ollama|openai|anthropic|gemini api/.test(msg)) return 'LW-AI-603'
  if (/ai returned an empty|unsafe snippet/.test(msg)) return 'LW-AI-604'

  if (/publish/.test(p) || /publish|github|cloudflare pages/.test(msg)) {
    if (/connect your|not connected/.test(msg)) return 'LW-PUB-401'
    if (/unsafe publish|likha-motion\.js|base64|must include index\.html/.test(msg)) return 'LW-PUB-402'
    if (/cloudflare pages/.test(msg)) return 'LW-PUB-404'
    if (/github/.test(msg)) return 'LW-PUB-403'
    return 'LW-PUB-405'
  }

  if (/\.penpot|valid json|corrupted|valid zip/.test(msg)) return 'LW-CONN-501'
  if (/silex v3|grapesjs project|penpot file/.test(msg)) return 'LW-CONN-502'
  if (/png, jpeg, webp|24 megapixel|valid image/.test(msg)) return 'LW-CONN-503'

  if (p.includes('/api/orgs') || /organization/.test(msg)) {
    if (status === 404) return 'LW-ORG-301'
    if (/invitation/.test(msg)) return 'LW-ORG-303'
    return 'LW-ORG-302'
  }
  if (p.includes('/collab') || p.includes('/realtime') || /collaborat/.test(msg)) {
    if (/invitation/.test(msg)) return 'LW-ORG-303'
    if (status === 503) return 'LW-ORG-304'
    return 'LW-ORG-302'
  }

  if (status === 409) return /quota|limit/.test(msg) ? 'LW-PROJ-206' : 'LW-PROJ-201'
  if (status === 413 || /size limit|complexity/.test(msg)) return 'LW-PROJ-204'
  if (/unsafe|executable|script|css|iframe/.test(msg)) return 'LW-PROJ-205'
  if (status === 404) return 'LW-PROJ-202'
  if (status === 403) return 'LW-PROJ-203'
  if (/could not reach the workspace/.test(msg)) return 'LW-NET-701'
  if (/did not return project data/.test(msg)) return 'LW-NET-702'
  if (status === 503 || /not configured|temporarily unavailable/.test(msg)) return 'LW-SYS-901'
  return 'LW-SYS-999'
}

/**
 * Strips secrets, API keys, bearer tokens, email addresses, and sensitive query
 * parameters from diagnostic text so reports are safe to share publicly.
 */
export function scrubDiagnosticText(input: string): string {
  return input
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{8,}|gh[opsu]_[A-Za-z0-9]{10,}|AIza[A-Za-z0-9_-]{16,}|cf_[A-Za-z0-9_-]{10,})\b/g, '[REDACTED_KEY]')
    .replace(/([?&](?:invite|code|state|token|key|api_key|org_invite|collab)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 400)
}

/**
 * Normalizes any thrown error into a structured `LikhaErrorDetails` record
 * ready for UI rendering and tech-support report copying.
 */
export function normalizeLikhaError(
  error: unknown,
  context: {
    surface: LikhaSurface
    action?: string
    appVersion?: string
    mode?: string
    theme?: string
    browser?: string
  },
): LikhaErrorDetails {
  const rawMessage = error instanceof Error && error.message.trim()
    ? error.message.trim()
    : 'The operation failed. Your current work remains open.'
  const isStructured = error instanceof LikhaError
  const httpStatus = isStructured ? error.httpStatus : undefined
  const errorCode = isStructured
    ? error.errorCode
    : inferErrorCode(httpStatus ?? 0, rawMessage)
  const refId = isStructured ? error.refId : createSupportRef()
  const catalog = ERROR_CATALOG[errorCode]

  return {
    errorCode,
    refId,
    message: scrubDiagnosticText(rawMessage),
    httpStatus: httpStatus ?? (catalog.defaultStatus > 0 ? catalog.defaultStatus : undefined),
    surface: context.surface,
    action: context.action ? scrubDiagnosticText(context.action) : undefined,
    timestamp: new Date().toISOString(),
    appVersion: context.appVersion,
    mode: context.mode,
    theme: context.theme,
    browser: context.browser,
    hint: catalog.hint,
  }
}

/** Formats a secret-scrubbed, copy-pasteable plain-text block for tech support. */
export function formatSupportReport(details: LikhaErrorDetails): string {
  const lines = [
    '--- Likha Web Support Diagnostics ---',
    `Error Code: ${details.errorCode} (${ERROR_CATALOG[details.errorCode].domain})`,
    `Support Ref: ${details.refId}`,
    ...(details.httpStatus ? [`HTTP Status: ${details.httpStatus}`] : []),
    `Surface: ${details.surface}${details.action ? ` (${details.action})` : ''}`,
    `Time (UTC): ${details.timestamp}`,
    ...(details.appVersion ? [`App Version: ${details.appVersion}`] : []),
    ...(details.mode || details.theme ? [`Mode / Theme: ${details.mode || 'n/a'} / ${details.theme || 'n/a'}`] : []),
    ...(details.browser ? [`Browser: ${scrubDiagnosticText(details.browser)}`] : []),
    `Message: ${scrubDiagnosticText(details.message)}`,
    `Suggested Action: ${details.hint}`,
    '-------------------------------------',
  ]
  return lines.join('\n')
}
