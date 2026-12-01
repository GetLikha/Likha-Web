// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { Env, HttpError, body, email, identifier, json, limit, now } from './types'
import { authConfigured, cookie, hash, origin, randomToken } from './crypto'
import { csrf, rate, requireFresh, requireOrigin, session } from './session'
import { emailStart, emailVerify, googleCallback, googleStart } from './auth'
import { projectDelete, projectGet, projectList, projectSave, projectVersion } from './projects'

function logSecurityEvent(status: number, method: string, path: string, reason: string) {
  if (![401, 403, 429, 500].includes(status)) return
  const payload = JSON.stringify({ event: 'security', status, method, path, reason, ts: new Date().toISOString() })
  if (status >= 500) console.error(payload)
  else console.warn(payload)
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    if (env.ENVIRONMENT === 'production' && url.protocol === 'http:') {
      url.protocol = 'https:'
      return new Response(null, { status: 301, headers: { Location: url.toString(), 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } })
    }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Build the static assets first.', { status: 404 })
    try {
      if (url.origin !== origin(env)) throw new HttpError(403, 'This API belongs to a different site origin.')
      if (!['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(request.method)) throw new HttpError(405, 'Method not allowed.')
      if (!['GET'].includes(request.method)) requireOrigin(request, env)
      const path = url.pathname
      if (path === '/api/config' && request.method === 'GET') return json({ mode: 'cloud', emailEnabled: authConfigured(env) && !!(env.BREVO_API_KEY && env.EMAIL_FROM), googleEnabled: authConfigured(env) && !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), registrationMode: env.REGISTRATION_MODE || 'invite', limits: { users: limit(env.MAX_USERS, 20, 20), sitesPerUser: limit(env.MAX_SITES_PER_USER, 3, 5), projectBytes: 512 * 1024, historyVersions: 10, globalSavesPerDay: 500 }, driveEnabled: false, collaborationEnabled: false, publishingEnabled: false })
      if (path === '/api/auth/email/start' && request.method === 'POST') return await emailStart(request, env, ctx)
      if (path === '/api/auth/email/verify' && request.method === 'POST') return await emailVerify(request, env)
      if (path === '/api/auth/google/start' && request.method === 'GET') return await googleStart(request, env)
      if (path === '/api/auth/google/callback' && request.method === 'GET') return await googleCallback(request, env)
      const auth = await session(request, env)
      const expectedAccount = request.headers.get('x-vibe-account')
      if (expectedAccount && expectedAccount !== auth.user.id) throw new HttpError(401, 'The active account changed in another tab. Preserve your edits and reopen this workspace.')
      if (request.method !== 'GET') csrf(request, auth, env)
      if (path === '/api/session' && request.method === 'GET') {
        const google = await env.DB.prepare('SELECT 1 FROM identities WHERE provider=\'google\' AND user_id=?').bind(auth.user.id).first()
        return json({ user: { id: auth.user.id, name: auth.user.name, email: auth.user.email, role: auth.user.role, googleLinked: !!google }, csrf: auth.csrf })
      }
      if (path === '/api/auth/logout' && request.method === 'POST') {
        await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await hash(auth.token)).run()
        return json({ signedOut: true }, 200, { 'Set-Cookie': cookie(env, 'session', '', 0) })
      }
      if (path === '/api/auth/logout-others' && request.method === 'POST') {
        requireFresh(auth)
        const result = await env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(auth.user.id, await hash(auth.token)).run()
        return json({ revoked: result.meta.changes })
      }
      if (path === '/api/account' && request.method === 'DELETE') {
        requireFresh(auth)
        if (auth.user.role === 'admin') throw new HttpError(403, 'The bootstrap administrator account cannot be deleted through this control.')
        const confirmation = await body(request)
        if (confirmation.email !== auth.user.email) throw new HttpError(400, 'Type the exact account email to confirm deletion.')
        await env.DB.batch([
          env.DB.prepare('DELETE FROM email_challenges WHERE email=?').bind(auth.user.email),
          env.DB.prepare('DELETE FROM oauth_states WHERE user_id=?').bind(auth.user.id),
          env.DB.prepare('DELETE FROM users WHERE id=? AND role<>\'admin\'').bind(auth.user.id),
        ])
        return json({ deleted: true }, 200, { 'Set-Cookie': cookie(env, 'session', '', 0) })
      }
      if (path === '/api/projects' && request.method === 'GET') return await projectList(env, auth)
      const version = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/versions\/(\d{1,16})$/.exec(path)
      if (version && request.method === 'GET') return await projectVersion(env, auth, version[1], Number(version[2]))
      const project = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})(\/history)?$/.exec(path)
      if (project) {
        if (request.method === 'GET') return await projectGet(env, auth, project[1], !!project[2])
        if (!project[2] && request.method === 'PUT') return await projectSave(request, env, auth, project[1])
        if (!project[2] && request.method === 'DELETE') return await projectDelete(request, env, auth, project[1])
      }
      if (path.startsWith('/api/admin/')) {
        if (auth.user.role !== 'admin') throw new HttpError(403, 'Administrator access is required.')
        if (request.method !== 'GET') requireFresh(auth)
        if (path === '/api/admin/overview' && request.method === 'GET') {
          const users = await env.DB.prepare('SELECT id,email,name,role,status,created_at FROM users ORDER BY created_at DESC LIMIT 20').all()
          const usage = await env.DB.prepare('SELECT COUNT(*) versions,COALESCE(SUM(bytes),0) bytes FROM project_versions').first()
          return json({ users: users.results, projectStorage: usage, storageLimit: limit(env.MAX_STORAGE_BYTES, 64 * 1024 * 1024, 64 * 1024 * 1024) })
        }
        if (path === '/api/admin/invites' && request.method === 'GET') {
          const invites = await env.DB.prepare('SELECT id,email,max_uses,uses,expires_at,revoked FROM beta_invites ORDER BY expires_at DESC LIMIT 50').all()
          return json({ invites: invites.results })
        }
        if (path === '/api/admin/invites' && request.method === 'POST') {
          await rate(env, 'beta-invites:create', 100, 86400)
          const input = await body(request)
          const address = input.email ? email(input.email) : null
          const uses = input.maxUses === undefined ? 1 : Number(input.maxUses)
          const days = input.days === undefined ? 7 : Number(input.days)
          if (!Number.isSafeInteger(uses) || uses < 1 || uses > 20 || !Number.isSafeInteger(days) || days < 1 || days > 30) throw new HttpError(400, 'Invitations allow 1–20 uses and expire in 1–30 days.')
          const token = randomToken(); const id = crypto.randomUUID()
          await env.DB.prepare('INSERT INTO beta_invites(token_hash,id,email,max_uses,expires_at,created_by) VALUES(?,?,?,?,?,?)').bind(await hash(token), id, address, uses, now() + days * 86400, auth.user.id).run()
          return json({ id, code: token, url: `${origin(env)}/signin?invite=${token}` }, 201)
        }
        const invite = /^\/api\/admin\/invites\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
        if (invite && request.method === 'DELETE') {
          await env.DB.prepare('UPDATE beta_invites SET revoked=1 WHERE id=?').bind(identifier(invite[1])).run()
          return json({ revoked: true })
        }
        const user = /^\/api\/admin\/users\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
        if (user && request.method === 'PATCH') {
          const input = await body(request)
          if (!['approved', 'blocked'].includes(String(input.status)) || user[1] === auth.user.id) throw new HttpError(400, 'Choose another account and a valid approval state.')
          const changed = await env.DB.prepare('UPDATE users SET status=? WHERE id=? AND role<>\'admin\' RETURNING id').bind(input.status, identifier(user[1])).first()
          if (!changed) throw new HttpError(404, 'User not found or protected administrator.')
          return json({ updated: true })
        }
      }
      throw new HttpError(404, 'API operation not found.')
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      const safeReason = error instanceof HttpError ? error.message : 'internal_error'
      logSecurityEvent(status, request.method, url.pathname, safeReason)
      const extraHeaders: Record<string, string> = {}
      if (origin(env).startsWith('https://')) extraHeaders['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
      if (url.pathname === '/api/auth/google/callback' && !(error instanceof HttpError && error.status === 503)) return new Response(null, { status: 302, headers: { ...extraHeaders, Location: `/signin?error=${error instanceof HttpError && error.status === 409 ? 'link-email' : 'google'}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Set-Cookie': cookie(env, 'oauth', '', 0) } })
      return json({ error: error instanceof HttpError ? error.message : 'Internal server error.', code: status }, status, extraHeaders)
    }
  },
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    const timestamp = now()
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(timestamp),
      env.DB.prepare('DELETE FROM email_challenges WHERE expires_at<=?').bind(timestamp),
      env.DB.prepare('DELETE FROM oauth_states WHERE expires_at<=?').bind(timestamp),
      env.DB.prepare('DELETE FROM rate_limits WHERE expires_at<=?').bind(timestamp),
      env.DB.prepare('DELETE FROM beta_invites WHERE expires_at<?').bind(timestamp - 90 * 86400),
    ])
  },
} satisfies ExportedHandler<Env>
