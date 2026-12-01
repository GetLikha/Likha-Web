/**
 * @fileoverview Authenticated user account and session lifecycle endpoints
 * (`/api/session`, `/api/auth/logout`, `/api/auth/logout-others`, `/api/account`).
 *
 * Every handler assumes the caller has already verified the session cookie and,
 * for mutations, verified `Origin` and CSRF headers. High-risk operations
 * (`logoutOthers`, `deleteAccount`) additionally enforce a fresh sign-in
 * window via {@link requireFresh}.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { Authenticated, Env, HttpError, body, json } from './types'
import { cookie, hash } from './crypto'
import { requireFresh } from './session'

/**
 * Returns the authenticated user's profile, Google-link status, and per-session CSRF token.
 */
export async function sessionInfo(env: Env, auth: Authenticated): Promise<Response> {
  const [google, github] = await Promise.all([
    env.DB.prepare('SELECT 1 FROM identities WHERE provider=\'google\' AND user_id=?').bind(auth.user.id).first(),
    env.DB.prepare('SELECT 1 FROM identities WHERE provider=\'github\' AND user_id=?').bind(auth.user.id).first(),
  ])
  return json({
    user: {
      id: auth.user.id,
      name: auth.user.name,
      email: auth.user.email,
      role: auth.user.role,
      googleLinked: !!google,
      githubLinked: !!github,
    },
    csrf: auth.csrf,
  })
}

/**
 * Revokes the caller's current session in D1 and clears the session cookie.
 */
export async function logout(env: Env, auth: Authenticated): Promise<Response> {
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?')
    .bind(await hash(auth.token))
    .run()
  return json({ signedOut: true }, 200, { 'Set-Cookie': cookie(env, 'session', '', 0) })
}

/**
 * Revokes all other active sessions belonging to the authenticated user while
 * keeping the current session valid. Requires a fresh sign-in (<= 15 minutes).
 */
export async function logoutOthers(env: Env, auth: Authenticated): Promise<Response> {
  requireFresh(auth)
  const result = await env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?')
    .bind(auth.user.id, await hash(auth.token))
    .run()
  return json({ revoked: result.meta.changes })
}

/**
 * Permanently deletes a non-admin user account and cascades all owned projects,
 * versions, chunks, sessions, and identities. Requires a fresh sign-in and an
 * exact email confirmation in the request body.
 */
export async function deleteAccount(request: Request, env: Env, auth: Authenticated): Promise<Response> {
  requireFresh(auth)
  if (auth.user.role === 'admin') {
    throw new HttpError(403, 'The bootstrap administrator account cannot be deleted through this control.')
  }
  const confirmation = await body(request)
  if (confirmation.email !== auth.user.email) {
    throw new HttpError(400, 'Type the exact account email to confirm deletion.')
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM email_challenges WHERE email=?').bind(auth.user.email),
    env.DB.prepare('DELETE FROM oauth_states WHERE user_id=?').bind(auth.user.id),
    env.DB.prepare('DELETE FROM users WHERE id=? AND role<>\'admin\'').bind(auth.user.id),
  ])
  return json({ deleted: true }, 200, { 'Set-Cookie': cookie(env, 'session', '', 0) })
}
