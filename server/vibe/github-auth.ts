/**
 * @fileoverview GitHub OAuth (sign-in, account linking, and incremental
 * publishing authorization) plus AES-GCM encrypted provider connection
 * management for GitHub and Cloudflare Pages.
 *
 * Security invariants:
 * - Sign-in requests minimal `read:user user:email` scopes; publishing
 *   incrementally requests `repo read:org` only when explicitly connected.
 * - OAuth state is browser-cookie bound in D1 (`oauth_states`).
 * - Existing accounts are never auto-linked across providers (409).
 * - Provider access tokens are AES-GCM sealed with `AUTH_SECRET` in D1
 *   (`provider_connections`) and never returned to the browser.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { Authenticated, Env, HttpError, UserRow, body, email, json, now } from './types'
import { cookie, hash, origin, randomToken, readCookie, seal, unseal } from './crypto'
import { rate, register, session, startSession } from './session'

function enabled(env: Env): void {
  if (env.SIGNIN_DISABLED === 'true') throw new HttpError(503, 'Sign-in is temporarily unavailable.')
}

async function inviteHash(value: unknown): Promise<string> {
  if (value === undefined || value === '') return ''
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(value)) {
    throw new HttpError(400, 'Invalid invitation code.')
  }
  return hash(value)
}

/** Starts GitHub OAuth for `login`, `link`, or `publish` (incremental scopes). */
export async function githubStart(request: Request, env: Env): Promise<Response> {
  enabled(env)
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    throw new HttpError(503, 'GitHub sign-in has not been configured.')
  }
  const url = new URL(request.url)
  const rawPurpose = url.searchParams.get('purpose') || (url.searchParams.get('link') === '1' ? 'link' : 'login')
  const purpose = rawPurpose === 'link' || rawPurpose === 'publish' ? rawPurpose : 'login'
  let auth: Authenticated | undefined
  if (purpose === 'link' || purpose === 'publish') auth = await session(request, env)

  await rate(env, 'github-start:global', 300, 86400)
  await rate(env, `github-start:${request.headers.get('cf-connecting-ip') || 'local'}`, 20, 3600)

  const state = randomToken()
  const browser = randomToken()
  const scope = purpose === 'publish' ? 'read:user user:email repo read:org' : 'read:user user:email'

  await env.DB.prepare(
    'INSERT INTO oauth_states(state_hash,browser_hash,verifier,nonce,invite_hash,user_id,purpose,expires_at) VALUES(?,?,?,?,?,?,?,?)',
  ).bind(
    await hash(state),
    await hash(browser),
    await seal(env, scope, `github:${state}`),
    randomToken(),
    await inviteHash(url.searchParams.get('invite') || ''),
    auth?.user.id || null,
    `github:${purpose}`,
    now() + 600,
  ).run()

  const target = new URL('https://github.com/login/oauth/authorize')
  target.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: `${origin(env)}/api/auth/github/callback`,
    scope,
    state,
  }).toString()

  return new Response(null, {
    status: 302,
    headers: {
      Location: target.href,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Set-Cookie': cookie(env, 'oauth', browser, 600),
    },
  })
}

/** Completes GitHub OAuth callback, verifying verified email and sealing tokens when publishing. */
export async function githubCallback(request: Request, env: Env): Promise<Response> {
  enabled(env)
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    throw new HttpError(503, 'GitHub sign-in has not been configured.')
  }
  await rate(env, `github-callback:${request.headers.get('cf-connecting-ip') || 'local'}`, 30, 3600)
  const url = new URL(request.url)
  const state = url.searchParams.get('state') || ''
  const code = url.searchParams.get('code') || ''
  const oauthCookie = readCookie(request, env, 'oauth')
  if (!/^[a-zA-Z0-9_-]{43}$/.test(state) || !code || code.length > 4096 || !oauthCookie) {
    throw new HttpError(400, 'GitHub authorization was cancelled or invalid. Start again.')
  }

  const flow = await env.DB.prepare(
    'DELETE FROM oauth_states WHERE state_hash=? AND browser_hash=? AND expires_at>? RETURNING *',
  ).bind(await hash(state), await hash(oauthCookie), now()).first<{
    verifier: string
    invite_hash: string
    user_id: string | null
    purpose: string
  }>()
  if (!flow || !flow.purpose.startsWith('github:')) {
    throw new HttpError(400, 'This GitHub sign-in expired, was already used, or belongs to another browser.')
  }
  const requestedScopes = await unseal(env, flow.verifier, `github:${state}`)

  let exchanged: Response
  try {
    exchanged = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'Likha-Web' },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${origin(env)}/api/auth/github/callback`,
      }),
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new HttpError(502, 'Could not reach GitHub to finish sign-in. Please try again.')
  }
  if (!exchanged.ok) throw new HttpError(400, 'GitHub could not complete this authorization. Start again.')
  let tokenData: { access_token?: string; scope?: string }
  try {
    tokenData = await exchanged.json() as { access_token?: string; scope?: string }
  } catch {
    throw new HttpError(502, 'GitHub returned an unreadable token response.')
  }
  if (typeof tokenData.access_token !== 'string' || !tokenData.access_token) {
    throw new HttpError(400, 'GitHub returned an invalid token response.')
  }

  const ghHeaders = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Likha-Web',
  }
  let userRes: Response
  let emailsRes: Response
  try {
    [userRes, emailsRes] = await Promise.all([
      fetch('https://api.github.com/user', { headers: ghHeaders, signal: AbortSignal.timeout(10_000) }),
      fetch('https://api.github.com/user/emails', { headers: ghHeaders, signal: AbortSignal.timeout(10_000) }),
    ])
  } catch {
    throw new HttpError(502, 'Could not reach GitHub profile service. Please try again.')
  }
  if (!userRes.ok || !emailsRes.ok) throw new HttpError(400, 'Could not verify your GitHub account profile.')
  let ghUser: { id?: number | string; login?: string }
  let ghEmails: Array<{ email?: string; primary?: boolean; verified?: boolean }>
  try {
    [ghUser, ghEmails] = await Promise.all([
      userRes.json() as Promise<{ id?: number | string; login?: string }>,
      emailsRes.json() as Promise<Array<{ email?: string; primary?: boolean; verified?: boolean }>>,
    ])
  } catch {
    throw new HttpError(502, 'GitHub returned an unreadable profile response.')
  }
  if (!Array.isArray(ghEmails)) {
    throw new HttpError(502, 'GitHub returned an invalid email list.')
  }
  const subject = ghUser.id !== undefined ? String(ghUser.id) : ''
  const loginName = typeof ghUser.login === 'string' && ghUser.login.trim() ? ghUser.login.trim().slice(0, 80) : 'github-user'
  const verifiedPrimary = ghEmails.find(e => e.primary && e.verified && typeof e.email === 'string')
    || ghEmails.find(e => e.verified && typeof e.email === 'string')
  if (!subject || !verifiedPrimary?.email) {
    throw new HttpError(400, 'Your GitHub account must have a verified email address.')
  }
  const verifiedEmail = email(verifiedPrimary.email)

  const purpose = flow.purpose.slice('github:'.length)

  if (purpose === 'publish') {
    const auth = await session(request, env)
    if (auth.user.id !== flow.user_id) throw new HttpError(403, 'GitHub connection does not match the active session.')
    const sealed = await seal(env, tokenData.access_token, `provider:github:${auth.user.id}`)
    await env.DB.prepare(
      `INSERT INTO provider_connections(user_id,provider,account_label,account_id,sealed_token,scopes,updated_at)
       VALUES(?,?,?,?,?,?,?)
       ON CONFLICT(user_id,provider) DO UPDATE SET account_label=excluded.account_label,account_id=excluded.account_id,sealed_token=excluded.sealed_token,scopes=excluded.scopes,updated_at=excluded.updated_at`,
    ).bind(auth.user.id, 'github', loginName, subject, sealed, tokenData.scope || requestedScopes, now()).run()

    const headers = new Headers({ Location: '/dashboard?connected=github', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    headers.append('Set-Cookie', cookie(env, 'oauth', '', 0))
    return new Response(null, { status: 302, headers })
  }

  let user = await env.DB.prepare(
    'SELECT u.* FROM identities i JOIN users u ON u.id=i.user_id WHERE i.provider=\'github\' AND i.subject=?',
  ).bind(subject).first<UserRow>()

  if (purpose === 'link') {
    const auth = await session(request, env)
    if (auth.user.id !== flow.user_id || auth.user.email !== verifiedEmail || (user && user.id !== auth.user.id)) {
      throw new HttpError(403, 'This GitHub account cannot be linked to this session.')
    }
    if (!user) {
      await env.DB.prepare('INSERT INTO identities(provider,subject,user_id) VALUES(\'github\',?,?)')
        .bind(subject, auth.user.id)
        .run()
    }
    user = auth.user
  } else if (!user) {
    const existing = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(verifiedEmail).first()
    if (existing) {
      throw new HttpError(409, 'Use email sign-in first, then link GitHub from your account settings. Existing accounts are never linked automatically.')
    }
    user = await register(env, verifiedEmail, flow.invite_hash, { provider: 'github', subject })
  }

  if (user.status !== 'approved') throw new HttpError(403, 'This account cannot sign in.')
  const headers = new Headers({ Location: '/dashboard', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  headers.append('Set-Cookie', await startSession(env, user))
  headers.append('Set-Cookie', cookie(env, 'oauth', '', 0))
  return new Response(null, { status: 302, headers })
}

/** Reads an AES-GCM sealed provider token from D1 for server-side API calls only. */
export async function readProviderConnection(
  env: Env,
  userId: string,
  provider: 'github' | 'cloudflare',
): Promise<{ accountLabel: string; accountId: string; token: string; scopes: string } | null> {
  const row = await env.DB.prepare(
    'SELECT account_label, account_id, sealed_token, scopes FROM provider_connections WHERE user_id=? AND provider=?',
  ).bind(userId, provider).first<{ account_label: string; account_id: string; sealed_token: string; scopes: string }>()
  if (!row) return null
  const token = await unseal(env, row.sealed_token, `provider:${provider}:${userId}`)
  return { accountLabel: row.account_label, accountId: row.account_id, token, scopes: row.scopes }
}

/** Handles `/api/connections*` endpoints (never returning raw tokens). */
export async function handleConnectionsRequest(request: Request, env: Env, auth: Authenticated, path: string): Promise<Response | null> {
  if (path === '/api/connections' && request.method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT provider, account_label, account_id, scopes, updated_at FROM provider_connections WHERE user_id=?',
    ).bind(auth.user.id).all<{ provider: 'github' | 'cloudflare'; account_label: string; account_id: string; scopes: string; updated_at: number }>()
    const byProvider = new Map(rows.results.map(r => [r.provider, r]))
    const gh = byProvider.get('github')
    const cf = byProvider.get('cloudflare')
    return json({
      github: gh ? { connected: true, accountLabel: gh.account_label, scopes: gh.scopes, updatedAt: gh.updated_at } : { connected: false },
      cloudflare: cf ? { connected: true, accountLabel: cf.account_label, accountId: cf.account_id, updatedAt: cf.updated_at } : { connected: false },
    })
  }

  if (path === '/api/connections/cloudflare' && request.method === 'POST') {
    await rate(env, `cf-connect:${auth.user.id}`, 10, 3600)
    const input = await body(request)
    const accountId = typeof input.accountId === 'string' ? input.accountId.trim().toLowerCase() : ''
    const apiToken = typeof input.apiToken === 'string' ? input.apiToken.trim() : ''
    const label = typeof input.label === 'string' && input.label.trim() ? input.label.trim().slice(0, 60) : `Cloudflare (${accountId.slice(0, 8)}…)`
    if (!/^[a-f0-9]{32}$/.test(accountId)) {
      throw new HttpError(400, 'Enter a valid 32-character Cloudflare Account ID.')
    }
    if (apiToken.length < 20 || apiToken.length > 256 || /\s/.test(apiToken)) {
      throw new HttpError(400, 'Enter a valid scoped Cloudflare Pages API token.')
    }

    // Verify token works against Cloudflare Pages API (and returns success: true) before sealing in D1.
    let verify: Response
    try {
      verify = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects?per_page=1`, {
        headers: { Authorization: `Bearer ${apiToken}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw new HttpError(502, 'Could not reach the Cloudflare Pages API. Please try again.')
    }
    const verifyJson = await verify.json().catch(() => null) as { success?: boolean } | null
    if (!verify.ok || !verifyJson || verifyJson.success !== true) {
      throw new HttpError(400, 'Could not verify Cloudflare Pages access with that Account ID and API token.')
    }

    const sealed = await seal(env, apiToken, `provider:cloudflare:${auth.user.id}`)
    await env.DB.prepare(
      `INSERT INTO provider_connections(user_id,provider,account_label,account_id,sealed_token,scopes,updated_at)
       VALUES(?,?,?,?,?,?,?)
       ON CONFLICT(user_id,provider) DO UPDATE SET account_label=excluded.account_label,account_id=excluded.account_id,sealed_token=excluded.sealed_token,updated_at=excluded.updated_at`,
    ).bind(auth.user.id, 'cloudflare', label, accountId, sealed, 'pages:edit', now()).run()
    return json({ connected: true, accountLabel: label, accountId }, 201)
  }

  if ((path === '/api/connections/github' || path === '/api/connections/cloudflare') && request.method === 'DELETE') {
    const provider = path.endsWith('/github') ? 'github' : 'cloudflare'
    await env.DB.prepare('DELETE FROM provider_connections WHERE user_id=? AND provider=?')
      .bind(auth.user.id, provider)
      .run()
    return json({ disconnected: true, provider })
  }

  return null
}
