/**
 * @fileoverview Operator administration endpoints under `/api/admin/*`.
 *
 * Enforces `role === 'admin'` on every request and {@link requireFresh} on all
 * state-changing operations (invite creation/revocation and user approval/blocking).
 * All D1 statements are strictly parameterized and never return raw invite tokens
 * after initial creation.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { Authenticated, Env, HttpError, body, email, identifier, json, limit, now } from './types'
import { hash, origin, randomToken } from './crypto'
import { rate, requireFresh } from './session'

const DEFAULT_STORAGE_BUDGET_BYTES = 64 * 1024 * 1024

/**
 * Dispatches authenticated `/api/admin/*` requests after verifying administrator
 * privileges and fresh-session requirements for mutations.
 */
export async function handleAdminRequest(
  request: Request,
  env: Env,
  auth: Authenticated,
  path: string,
): Promise<Response | undefined> {
  if (!path.startsWith('/api/admin/')) return undefined
  if (auth.user.role !== 'admin') throw new HttpError(403, 'Administrator access is required.')
  if (request.method !== 'GET') requireFresh(auth)

  if (path === '/api/admin/overview' && request.method === 'GET') {
    const users = await env.DB.prepare(
      'SELECT id,email,name,role,status,created_at FROM users ORDER BY created_at DESC LIMIT 20',
    ).all()
    const usage = await env.DB.prepare(
      'SELECT COUNT(*) versions,COALESCE(SUM(bytes),0) bytes FROM project_versions',
    ).first()
    return json({
      users: users.results,
      projectStorage: usage,
      storageLimit: limit(env.MAX_STORAGE_BYTES, DEFAULT_STORAGE_BUDGET_BYTES, DEFAULT_STORAGE_BUDGET_BYTES),
    })
  }

  if (path === '/api/admin/invites' && request.method === 'GET') {
    const invites = await env.DB.prepare(
      'SELECT id,email,max_uses,uses,expires_at,revoked FROM beta_invites ORDER BY expires_at DESC LIMIT 50',
    ).all()
    return json({ invites: invites.results })
  }

  if (path === '/api/admin/invites' && request.method === 'POST') {
    await rate(env, 'beta-invites:create', 100, 86400)
    const input = await body(request)
    const address = input.email ? email(input.email) : null
    const uses = input.maxUses === undefined ? 1 : Number(input.maxUses)
    const days = input.days === undefined ? 7 : Number(input.days)
    if (
      !Number.isSafeInteger(uses) || uses < 1 || uses > 20 ||
      !Number.isSafeInteger(days) || days < 1 || days > 30
    ) {
      throw new HttpError(400, 'Invitations allow 1–20 uses and expire in 1–30 days.')
    }
    const token = randomToken()
    const id = crypto.randomUUID()
    await env.DB.prepare(
      'INSERT INTO beta_invites(token_hash,id,email,max_uses,expires_at,created_by) VALUES(?,?,?,?,?,?)',
    ).bind(await hash(token), id, address, uses, now() + days * 86400, auth.user.id).run()
    return json({ id, code: token, url: `${origin(env)}/signin?invite=${token}` }, 201)
  }

  const invite = /^\/api\/admin\/invites\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
  if (invite && request.method === 'DELETE') {
    await env.DB.prepare('UPDATE beta_invites SET revoked=1 WHERE id=?')
      .bind(identifier(invite[1]))
      .run()
    return json({ revoked: true })
  }

  const user = /^\/api\/admin\/users\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
  if (user && request.method === 'PATCH') {
    const input = await body(request)
    if (!['approved', 'blocked'].includes(String(input.status)) || user[1] === auth.user.id) {
      throw new HttpError(400, 'Choose another account and a valid approval state.')
    }
    const changed = await env.DB.prepare(
      'UPDATE users SET status=? WHERE id=? AND role<>\'admin\' RETURNING id',
    ).bind(input.status, identifier(user[1])).first()
    if (!changed) throw new HttpError(404, 'User not found or protected administrator.')
    return json({ updated: true })
  }

  return undefined
}
