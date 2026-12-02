/**
 * @fileoverview D1-backed session lookup, rate limiting, Origin/CSRF
 * enforcement, fresh-auth checks, and atomic invite/public user registration.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { Authenticated, Env, HttpError, UserRow, limit, now } from './types'
import { cookie, hash, mac, origin, randomToken, readCookie, same } from './crypto'
export async function rate(env: Env, key: string, maximum: number, seconds: number): Promise<void> {
  const bucket = `${Math.floor(now() / seconds)}:${await mac(env, `rate:${key}`)}`
  const row = await env.DB.prepare('INSERT INTO rate_limits(key,used,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET used=used+1 WHERE used<? RETURNING used').bind(bucket, now() + seconds * 2, maximum).first()
  if (!row) throw new HttpError(429, 'This operation reached its usage limit. Please try again later.', 'LW-AUTH-103')
}
export async function session(request: Request, env: Env): Promise<Authenticated> {
  if (env.SIGNIN_DISABLED === 'true') throw new HttpError(503, 'Sign-in is temporarily unavailable.', 'LW-SYS-901')
  const token = readCookie(request, env, 'session')
  if (!/^[a-zA-Z0-9_-]{43}$/.test(token)) throw new HttpError(401, 'Sign in to open your workspace.', 'LW-AUTH-101')
  const user = await env.DB.prepare('SELECT u.*,s.created_at authenticated_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.status=\'approved\'').bind(await hash(token), now()).first<UserRow & { authenticated_at: number }>()
  if (!user) throw new HttpError(401, 'Your session expired. Sign in again.', 'LW-AUTH-101')
  return { user, token, csrf: await mac(env, `csrf:${token}`), authenticatedAt: user.authenticated_at }
}
export function requireFresh(auth: Authenticated) {
  if (auth.authenticatedAt < now() - 900) throw new HttpError(403, 'Sign in again before changing account access or deleting an account. A fresh sign-in is valid for fifteen minutes.', 'LW-AUTH-104')
}
export function requireOrigin(request: Request, env: Env) {
  if (request.headers.get('origin') !== origin(env)) throw new HttpError(403, 'This request must come from your Likha Web site.', 'LW-AUTH-102')
  const site = request.headers.get('sec-fetch-site')
  if (site && !['same-origin', 'none'].includes(site)) throw new HttpError(403, 'Cross-site requests are not allowed.', 'LW-AUTH-102')
}
export function csrf(request: Request, auth: Authenticated, env: Env) {
  requireOrigin(request, env)
  if (!same(request.headers.get('x-vibe-csrf') || '', auth.csrf)) throw new HttpError(403, 'Refresh this page before trying again.', 'LW-AUTH-102')
}
export async function startSession(env: Env, user: UserRow): Promise<string> {
  const token = randomToken()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND (expires_at<=? OR token_hash IN (SELECT token_hash FROM sessions WHERE user_id=? ORDER BY created_at DESC,rowid DESC LIMIT -1 OFFSET 4))').bind(user.id, now(), user.id),
    env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)').bind(await hash(token), user.id, now() + 7 * 86400, now()),
  ])
  return cookie(env, 'session', token, 7 * 86400)
}
export async function register(env: Env, address: string, inviteHash: string, identity?: { provider: string; subject: string }): Promise<UserRow> {
  const existing = await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(address).first<UserRow>()
  if (existing) {
    if (identity) throw new HttpError(409, 'Sign in to the existing account before linking another sign-in method.')
    if (existing.status !== 'approved') throw new HttpError(403, 'This account cannot sign in.')
    return existing
  }
  const bootstrap = env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() === address
  const id = crypto.randomUUID()
  const allowedPublic = env.REGISTRATION_MODE === 'public'
  const allowedInvite = (env.REGISTRATION_MODE || 'invite') === 'invite'
  const result = await env.DB.batch([
    env.DB.prepare(`INSERT INTO users(id,email,name,role,status,created_at)
      SELECT ?,?,?,CASE WHEN ? AND NOT EXISTS(SELECT 1 FROM users WHERE role='admin') THEN 'admin' ELSE 'user' END,'approved',?
      WHERE (SELECT COUNT(*) FROM users)<? AND (? OR (? AND NOT EXISTS(SELECT 1 FROM users WHERE role='admin')) OR (? AND EXISTS(SELECT 1 FROM beta_invites WHERE token_hash=? AND (email IS NULL OR email=?) AND revoked=0 AND uses<max_uses AND expires_at>?)))`)
      .bind(id, address, address.split('@')[0].slice(0, 80), bootstrap ? 1 : 0, now(), limit(env.MAX_USERS, 20, 20), allowedPublic ? 1 : 0, bootstrap ? 1 : 0, allowedInvite ? 1 : 0, inviteHash, address, now()),
    env.DB.prepare('UPDATE beta_invites SET uses=uses+1 WHERE token_hash=? AND ? AND revoked=0 AND uses<max_uses AND expires_at>? AND (email IS NULL OR email=?) AND EXISTS(SELECT 1 FROM users WHERE id=? AND role<>\'admin\')').bind(inviteHash, allowedInvite ? 1 : 0, now(), address, id),
    ...(identity ? [env.DB.prepare('INSERT INTO identities(provider,subject,user_id) SELECT ?,?,id FROM users WHERE id=?').bind(identity.provider, identity.subject, id)] : []),
  ])
  if (!result[0].meta.changes) throw new HttpError(403, 'New accounts need an available invitation or registration is currently closed.')
  return (await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first<UserRow>())!
}
