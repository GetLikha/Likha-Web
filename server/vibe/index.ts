/**
 * @fileoverview Cloudflare Worker entrypoint for Likha Web Cloud Workspace Edition.
 *
 * Serves static assets via `env.ASSETS` and handles all same-origin `/api/*`
 * requests: HTTPS redirect in production, Origin/CSRF enforcement, route dispatch
 * to `auth.ts`, `account.ts`, `projects.ts`, and `admin.ts`, structured security
 * logging without leaking secrets or stack traces, and daily D1 cleanup cron.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { Env, HttpError, json, limit, now } from './types'
import { createSupportRef, inferErrorCode, LikhaErrorCode } from '../../editor/vibe/shared/error-codes'
import { resolveFeatureFlags } from '../../editor/vibe/shared/feature-flags'
import { authConfigured, cookie, origin } from './crypto'
import { csrf, requireOrigin, session } from './session'
import { emailStart, emailVerify, googleCallback, googleStart } from './auth'
import { deleteAccount, logout, logoutOthers, sessionInfo } from './account'
import { handleAdminRequest } from './admin'
import { handleCollabRequest } from './collaboration'
import { githubCallback, githubStart, handleConnectionsRequest } from './github-auth'
import { handleOrgRequest } from './organizations'
import { handlePublishingRequest } from './publishing'
import { projectDelete, projectGet, projectList, projectSave, projectVersion } from './projects'
export { CollabRoom } from './collab-room'

function logSecurityEvent(
  status: number,
  method: string,
  path: string,
  reason: string,
  errorCode: LikhaErrorCode,
  refId: string,
): void {
  if (![401, 403, 429, 500, 502, 503].includes(status)) return
  const payload = JSON.stringify({ event: 'security', status, errorCode, refId, method, path, reason, ts: new Date().toISOString() })
  if (status >= 500) console.error(payload)
  else console.warn(payload)
}

/**
 * Safely checks whether `APP_ORIGIN` is HTTPS without throwing inside error
 * handlers (where `origin(env)` itself may have raised a 503).
 */
function isHttpsOrigin(env: Env): boolean {
  try {
    return origin(env).startsWith('https://')
  } catch {
    return false
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    if (env.ENVIRONMENT === 'production' && url.protocol === 'http:') {
      url.protocol = 'https:'
      return new Response(null, {
        status: 301,
        headers: {
          Location: url.toString(),
          'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        },
      })
    }
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Build the static assets first.', { status: 404 })
    }

    try {
      if (url.origin !== origin(env)) throw new HttpError(403, 'This API belongs to a different site origin.')
      if (!['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(request.method)) {
        throw new HttpError(405, 'Method not allowed.')
      }
      if (request.method !== 'GET') requireOrigin(request, env)

      const path = url.pathname
      const flags = resolveFeatureFlags(env as unknown as Record<string, unknown>)
      if (path === '/api/region' && request.method === 'GET') {
        const cf = (request as Request & { cf?: { country?: unknown } }).cf
        const rawCountry = typeof cf?.country === 'string' && /^[A-Z]{2}$/i.test(cf.country) ? cf.country.toUpperCase() : 'US'
        return json({ country: rawCountry })
      }
      if (path === '/api/config' && request.method === 'GET') {
        return json({
          mode: 'cloud',
          emailEnabled: authConfigured(env) && !!(env.BREVO_API_KEY && env.EMAIL_FROM),
          googleEnabled: authConfigured(env) && !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
          githubEnabled: flags.directPublishing && authConfigured(env) && !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
          registrationMode: env.REGISTRATION_MODE || 'invite',
          limits: {
            users: limit(env.MAX_USERS, 20, 20),
            sitesPerUser: limit(env.MAX_SITES_PER_USER, 3, 5),
            projectBytes: 512 * 1024,
            historyVersions: 10,
            globalSavesPerDay: 500,
          },
          driveEnabled: false,
          collaborationEnabled: flags.collaboration,
          publishingEnabled: flags.directPublishing,
          organizationsEnabled: flags.organizations,
        })
      }
      if (path === '/api/auth/email/start' && request.method === 'POST') return await emailStart(request, env, ctx)
      if (path === '/api/auth/email/verify' && request.method === 'POST') return await emailVerify(request, env)
      if (path === '/api/auth/google/start' && request.method === 'GET') return await googleStart(request, env)
      if (path === '/api/auth/google/callback' && request.method === 'GET') return await googleCallback(request, env)
      if (path === '/api/auth/github/start' || path === '/api/auth/github/callback') {
        if (!flags.directPublishing) throw new HttpError(403, 'Direct publishing is temporarily disabled during Core Stabilization.')
        if (path === '/api/auth/github/start' && request.method === 'GET') return await githubStart(request, env)
        if (path === '/api/auth/github/callback' && request.method === 'GET') return await githubCallback(request, env)
      }

      // All routes below require an active, approved D1 session.
      const auth = await session(request, env)
      const expectedAccount = request.headers.get('x-vibe-account')
      if (expectedAccount && expectedAccount !== auth.user.id) {
        throw new HttpError(401, 'The active account changed in another tab. Preserve your edits and reopen this workspace.')
      }
      if (request.method !== 'GET') csrf(request, auth, env)

      if (path === '/api/session' && request.method === 'GET') return await sessionInfo(env, auth)
      if (path === '/api/auth/logout' && request.method === 'POST') return await logout(env, auth)
      if (path === '/api/auth/logout-others' && request.method === 'POST') return await logoutOthers(env, auth)
      if (path === '/api/account' && request.method === 'DELETE') return await deleteAccount(request, env, auth)

      if (path === '/api/projects' && request.method === 'GET') return await projectList(env, auth, url.searchParams.get('org'))
      const version = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/versions\/(\d{1,16})$/.exec(path)
      if (version && request.method === 'GET') return await projectVersion(env, auth, version[1], Number(version[2]))
      const project = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})(\/history)?$/.exec(path)
      if (project) {
        if (request.method === 'GET') return await projectGet(env, auth, project[1], !!project[2])
        if (!project[2] && request.method === 'PUT') return await projectSave(request, env, auth, project[1])
        if (!project[2] && request.method === 'DELETE') return await projectDelete(request, env, auth, project[1])
      }

      if (path.startsWith('/api/orgs') || path.startsWith('/api/org-invites')) {
        if (!flags.organizations) throw new HttpError(403, 'Organizations are temporarily disabled during Core Stabilization.')
        const orgResponse = await handleOrgRequest(request, env, auth, path)
        if (orgResponse) return orgResponse
      }

      if (path.startsWith('/api/connections') || path.startsWith('/api/publishing') || path.startsWith('/api/github') || path.startsWith('/api/cloudflare') || /^\/api\/projects\/[^/]+\/(publish|deployments)/.test(path)) {
        if (!flags.directPublishing) throw new HttpError(403, 'Direct publishing is temporarily disabled during Core Stabilization.')
        const connResponse = await handleConnectionsRequest(request, env, auth, path)
        if (connResponse) return connResponse
        const publishResponse = await handlePublishingRequest(request, env, auth, path)
        if (publishResponse) return publishResponse
      }

      if (path.startsWith('/api/collab') || /^\/api\/projects\/[^/]+\/(collab|realtime|members|invites|chat)(\/|$)/.test(path)) {
        if (!flags.collaboration) throw new HttpError(403, 'Collaboration is temporarily disabled during Core Stabilization.')
        const collabResponse = await handleCollabRequest(request, env, auth, path)
        if (collabResponse) return collabResponse
      }

      const adminResponse = await handleAdminRequest(request, env, auth, path)
      if (adminResponse) return adminResponse

      throw new HttpError(404, 'API operation not found.')
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      const safeReason = error instanceof HttpError ? error.message : 'internal_error'
      const errorCode = error instanceof HttpError && error.errorCode
        ? error.errorCode
        : inferErrorCode(status, safeReason, url.pathname)
      const refId = createSupportRef()
      logSecurityEvent(status, request.method, url.pathname, safeReason, errorCode, refId)
      const extraHeaders: Record<string, string> = {}
      if (isHttpsOrigin(env)) {
        extraHeaders['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
      }
      if ((url.pathname === '/api/auth/google/callback' || url.pathname === '/api/auth/github/callback') && !(error instanceof HttpError && error.status === 503)) {
        const provider = url.pathname.includes('/github/') ? 'github' : 'google'
        return new Response(null, {
          status: 302,
          headers: {
            ...extraHeaders,
            Location: `/signin?error=${error instanceof HttpError && error.status === 409 ? 'link-email' : provider}`,
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
            'Set-Cookie': cookie(env, 'oauth', '', 0),
          },
        })
      }
      return json(
        { error: error instanceof HttpError ? error.message : 'Internal server error.', code: status, errorCode, refId },
        status,
        extraHeaders,
      )
    }
  },

  /** Daily scheduled cleanup of expired sessions, challenges, OAuth states, rate-limit buckets, and old invites. */
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    const timestamp = now()
    try {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(timestamp),
        env.DB.prepare('DELETE FROM email_challenges WHERE expires_at<=?').bind(timestamp),
        env.DB.prepare('DELETE FROM oauth_states WHERE expires_at<=?').bind(timestamp),
        env.DB.prepare('DELETE FROM rate_limits WHERE expires_at<=?').bind(timestamp),
        env.DB.prepare('DELETE FROM beta_invites WHERE expires_at<?').bind(timestamp - 90 * 86400),
        env.DB.prepare('DELETE FROM project_invites WHERE expires_at<?').bind(timestamp - 30 * 86400),
        env.DB.prepare('DELETE FROM organization_invites WHERE expires_at<?').bind(timestamp - 30 * 86400),
      ])
    } catch {
      console.error(JSON.stringify({ event: 'cron_cleanup_error', ts: new Date().toISOString() }))
    }
  },
} satisfies ExportedHandler<Env>
