/**
 * @fileoverview Passwordless authentication handlers for the Cloudflare Worker:
 * 8-digit single-use email OTP (via Brevo) and Google OpenID Connect (PKCE +
 * state + nonce + JWKS verification).
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { Authenticated, Env, HttpError, UserRow, body, email, json, limit, now } from './types'
import { cookie, hash, mac, origin, randomToken, readCookie, same, seal, unseal } from './crypto'
import { rate, register, session, startSession } from './session'

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
function enabled(env: Env) { if (env.SIGNIN_DISABLED === 'true') throw new HttpError(503, 'Sign-in is temporarily unavailable.') }
async function inviteHash(value: unknown) {
  if (value === undefined || value === '') return ''
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(value)) throw new HttpError(400, 'Invalid invitation code.')
  return hash(value)
}
export async function emailStart(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  enabled(env)
  if (!env.BREVO_API_KEY || !env.EMAIL_FROM) throw new HttpError(503, 'Email sign-in has not been configured.')
  const input = await body(request)
  const address = email(input.email)
  const invitation = await inviteHash(input.invite)
  await rate(env, 'email-start:requests', 500, 86400)
  await rate(env, `email-start:ip:${request.headers.get('cf-connecting-ip') || 'local'}`, 10, 3600)
  await rate(env, `email-start:address:${address}`, 1, 60)
  await rate(env, `email-start:hour:${address}`, 5, 3600)
  const id = randomToken()
  const browser = randomToken()
  const existing = await env.DB.prepare('SELECT id,status FROM users WHERE email=?').bind(address).first<{ id: string; status: string }>()
  const invited = await env.DB.prepare('SELECT token_hash FROM beta_invites WHERE token_hash=? AND (email IS NULL OR email=?) AND revoked=0 AND uses<max_uses AND expires_at>?').bind(invitation, address, now()).first()
  const allowed = existing ? existing.status === 'approved' : env.REGISTRATION_MODE === 'public' || env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() === address || ((env.REGISTRATION_MODE || 'invite') === 'invite' && !!invited)
  if (allowed) {
    await rate(env, 'email-start:global', limit(env.EMAIL_DAILY_LIMIT, 50, 50), 86400)
    let number: number
    do { number = crypto.getRandomValues(new Uint32Array(1))[0] } while (number >= 4200000000)
    const code = String(number % 100000000).padStart(8, '0')
    await env.DB.prepare('INSERT INTO email_challenges(id,email,code_hash,invite_hash,browser_hash,expires_at) VALUES(?,?,?,?,?,?)').bind(id, address, await mac(env, `email:${id}:${address}:${code}`), invitation, await hash(browser), now() + 600).run()
    ctx.waitUntil((async () => {
      try {
        const result = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST', headers: { 'api-key': env.BREVO_API_KEY!, 'Content-Type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ sender: { email: email(env.EMAIL_FROM), name: 'Likha Web' }, to: [{ email: address }], subject: 'Your Likha Web sign-in code', textContent: `Your Likha Web code is ${code}. It expires in 10 minutes and works once. If you did not request it, ignore this email.` }),
          signal: AbortSignal.timeout(10000),
        })
        if (!result.ok) throw new Error('Email delivery failed')
      } catch {
        await env.DB.prepare('UPDATE email_challenges SET consumed=1 WHERE id=?').bind(id).run()
        // Do not log addresses, provider bodies, credentials or codes.
      }
    })())
  }
  return json({ challenge: id, message: 'If this address can sign in, a code will arrive shortly. Keep this browser open.' }, 202, { 'Set-Cookie': cookie(env, 'email', browser, 600) })
}
export async function emailVerify(request: Request, env: Env): Promise<Response> {
  enabled(env)
  const input = await body(request)
  if (typeof input.challenge !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(input.challenge) || typeof input.code !== 'string' || !/^\d{8}$/.test(input.code)) throw new HttpError(400, 'Enter the eight-digit code from your email.')
  await rate(env, 'email-verify:global', 1000, 86400)
  await rate(env, `email-verify:ip:${request.headers.get('cf-connecting-ip') || 'local'}`, 30, 3600)
  const row = await env.DB.prepare('UPDATE email_challenges SET attempts=attempts+1 WHERE id=? AND browser_hash=? AND consumed=0 AND attempts<5 AND expires_at>? RETURNING *')
    .bind(input.challenge, await hash(readCookie(request, env, 'email')), now()).first<{ id: string; email: string; code_hash: string; invite_hash: string }>()
  if (!row || !same(row.code_hash, await mac(env, `email:${row.id}:${row.email}:${input.code}`))) throw new HttpError(400, 'The code is invalid, expired, or has reached its attempt limit. Request a new code.')
  const consumed = await env.DB.prepare('UPDATE email_challenges SET consumed=1 WHERE id=? AND consumed=0 RETURNING id').bind(row.id).first()
  if (!consumed) throw new HttpError(400, 'This code has already been used.')
  const user = await register(env, row.email, row.invite_hash)
  const headers = new Headers()
  headers.append('Set-Cookie', await startSession(env, user))
  headers.append('Set-Cookie', cookie(env, 'email', '', 0))
  return json({ redirect: '/dashboard' }, 200, headers)
}
export async function googleStart(request: Request, env: Env): Promise<Response> {
  enabled(env)
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new HttpError(503, 'Google sign-in has not been configured.')
  const url = new URL(request.url)
  const linking = url.searchParams.get('link') === '1'
  let auth: Authenticated | undefined
  if (linking) auth = await session(request, env)
  await rate(env, 'google-start:global', 300, 86400)
  await rate(env, `google-start:${request.headers.get('cf-connecting-ip') || 'local'}`, 20, 3600)
  const state = randomToken(); const browser = randomToken(); const verifier = randomToken(48); const nonce = randomToken()
  await env.DB.prepare('INSERT INTO oauth_states(state_hash,browser_hash,verifier,nonce,invite_hash,user_id,purpose,expires_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(await hash(state), await hash(browser), await seal(env, verifier, `google:${state}`), nonce, await inviteHash(url.searchParams.get('invite') || ''), auth?.user.id || null, linking ? 'link' : 'login', now() + 600).run()
  const target = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  target.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${origin(env)}/api/auth/google/callback`, response_type: 'code', scope: 'openid email', state, nonce, code_challenge: await hash(verifier), code_challenge_method: 'S256', prompt: 'select_account' }).toString()
  return new Response(null, { status: 302, headers: { Location: target.href, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Set-Cookie': cookie(env, 'oauth', browser, 600) } })
}
export async function googleCallback(request: Request, env: Env): Promise<Response> {
  enabled(env)
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new HttpError(503, 'Google sign-in has not been configured.')
  const url = new URL(request.url)
  const state = url.searchParams.get('state') || ''; const code = url.searchParams.get('code') || ''
  if (!/^[a-zA-Z0-9_-]{43}$/.test(state) || !code || code.length > 4096) throw new HttpError(400, 'Google sign-in was cancelled or the response is invalid. Start again.')
  const flow = await env.DB.prepare('DELETE FROM oauth_states WHERE state_hash=? AND browser_hash=? AND expires_at>? RETURNING *')
    .bind(await hash(state), await hash(readCookie(request, env, 'oauth')), now()).first<{ verifier: string; nonce: string; invite_hash: string; user_id: string | null; purpose: string }>()
  if (!flow) throw new HttpError(400, 'This sign-in expired, was already used, or belongs to another browser. Start again.')
  const verifier = await unseal(env, flow.verifier, `google:${state}`)
  const exchanged = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: `${origin(env)}/api/auth/google/callback` }), signal: AbortSignal.timeout(10000) })
  if (!exchanged.ok) throw new HttpError(400, 'Google could not complete this sign-in. Start again.')
  const tokens = await exchanged.json() as { id_token?: string }
  if (typeof tokens.id_token !== 'string' || tokens.id_token.length > 16384) throw new HttpError(400, 'Google returned an invalid identity response.')
  let identity: { sub: string; email: string }
  try {
    const { payload } = await jwtVerify(tokens.id_token, googleKeys, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: env.GOOGLE_CLIENT_ID, algorithms: ['RS256'], requiredClaims: ['sub', 'email', 'email_verified', 'nonce', 'exp', 'iat'], maxTokenAge: '10m', clockTolerance: 5 })
    if (payload.email_verified !== true || typeof payload.nonce !== 'string' || !same(payload.nonce, flow.nonce) || typeof payload.sub !== 'string') throw new Error()
    identity = { sub: payload.sub, email: email(payload.email) }
  } catch { throw new HttpError(400, 'Google identity verification failed. Start again.') }
  let user = await env.DB.prepare('SELECT u.* FROM identities i JOIN users u ON u.id=i.user_id WHERE i.provider=\'google\' AND i.subject=?').bind(identity.sub).first<UserRow>()
  if (flow.purpose === 'link') {
    const auth = await session(request, env)
    if (auth.user.id !== flow.user_id || auth.user.email !== identity.email || (user && user.id !== auth.user.id)) throw new HttpError(403, 'This Google account cannot be linked to this session.')
    if (!user) await env.DB.prepare('INSERT INTO identities(provider,subject,user_id) VALUES(\'google\',?,?)').bind(identity.sub, auth.user.id).run()
    user = auth.user
  } else if (!user) {
    const existing = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(identity.email).first()
    if (existing) throw new HttpError(409, 'Use email sign-in first, then link Google from your account settings. Existing accounts are never linked automatically.')
    user = await register(env, identity.email, flow.invite_hash, { provider: 'google', subject: identity.sub })
  }
  if (user.status !== 'approved') throw new HttpError(403, 'This account cannot sign in.')
  const headers = new Headers({ Location: '/dashboard', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  headers.append('Set-Cookie', await startSession(env, user)); headers.append('Set-Cookie', cookie(env, 'oauth', '', 0))
  return new Response(null, { status: 302, headers })
}
