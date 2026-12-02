/**
 * @fileoverview Server-side multi-user collaboration routes and access control.
 *
 * Enforces owner/editor/viewer roles on every project HTTP endpoint and
 * WebSocket upgrade, manages expiring/revocable project invitations, handles
 * bounded per-site chat (max 100 messages), and dispatches room notifications
 * to the project's `CollabRoom` Durable Object.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { Authenticated, Env, HttpError, body, email, identifier, json, now } from './types'
import { hash, origin, randomToken } from './crypto'
import { rate } from './session'
import type { CollabRole } from './collab-room'
import { resolveOrgMembership } from './organizations'

const MAX_CHAT_MESSAGES = 100
const MAX_CHAT_LENGTH = 500
const MAX_MEMBERS_PER_PROJECT = 20

export interface ProjectAccessRow {
  id: string
  name: string
  owner_id: string
  org_id: string | null
  revision: number
  updated_at: string
  overview_heading: string
  overview_excerpt: string
  page_count: number
}

export interface ProjectAccess {
  project: ProjectAccessRow
  role: CollabRole
  canPublish: boolean
  canDelete: boolean
}

/**
 * Resolves the authenticated user's role and granular permissions on a project
 * (checking both organization membership for org-scoped sites and direct
 * ownership/membership for personal sites), throwing 404 for non-members.
 */
export async function resolveProjectAccess(env: Env, projectId: string, userId: string): Promise<ProjectAccess> {
  const id = identifier(projectId)
  const project = await env.DB.prepare('SELECT * FROM projects WHERE id=?').bind(id).first<ProjectAccessRow>()
  if (!project) throw new HttpError(404, 'Site not found in your workspace.')

  if (project.org_id) {
    const orgMember = await resolveOrgMembership(env, project.org_id, userId)
    if (orgMember) {
      if (orgMember.role === 'owner' || orgMember.role === 'admin') {
        return { project, role: 'owner', canPublish: true, canDelete: true }
      }
      if (orgMember.role === 'editor') {
        return { project, role: 'editor', canPublish: orgMember.canPublish, canDelete: orgMember.canDeleteSites }
      }
      return { project, role: 'viewer', canPublish: false, canDelete: false }
    }
  } else if (project.owner_id === userId) {
    return { project, role: 'owner', canPublish: true, canDelete: true }
  }

  const member = await env.DB.prepare('SELECT role FROM project_members WHERE project_id=? AND user_id=?')
    .bind(id, userId)
    .first<{ role: 'editor' | 'viewer' }>()
  if (!member) throw new HttpError(404, 'Site not found in your workspace.')
  return {
    project,
    role: member.role,
    canPublish: member.role === 'editor',
    canDelete: false,
  }
}

/**
 * Dispatches an internal JSON notification to the project's `CollabRoom`
 * Durable Object if the binding is configured.
 */
export async function notifyCollabRoom(env: Env, projectId: string, internalPath: string, payload: unknown): Promise<void> {
  if (!env.COLLAB_ROOM) return
  try {
    const stub = env.COLLAB_ROOM.get(env.COLLAB_ROOM.idFromName(projectId))
    await stub.fetch(`https://collab.internal${internalPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-collab-internal': '1' },
      body: JSON.stringify(payload),
    })
  } catch {
    // Non-fatal: D1 remains the authoritative source of truth.
  }
}

/**
 * Handles all `/api/projects/:id/{members,invites,chat,realtime}` and
 * `/api/collab/invites/accept` routes, returning `null` if `path` does not match.
 */
export async function handleCollabRequest(request: Request, env: Env, auth: Authenticated, path: string): Promise<Response | null> {
  // Accept an invitation by token (any approved signed-in user)
  if (path === '/api/collab/invites/accept' && request.method === 'POST') {
    await rate(env, `collab-accept:${auth.user.id}`, 30, 3600)
    const input = await body(request)
    const rawCode = typeof input.code === 'string' ? input.code.trim() : ''
    if (!/^[a-zA-Z0-9_-]{20,120}$/.test(rawCode)) {
      throw new HttpError(400, 'Enter a valid collaboration invitation code.')
    }
    const tokenHash = await hash(rawCode)
    const invite = await env.DB.prepare('SELECT * FROM project_invites WHERE token_hash=?')
      .bind(tokenHash)
      .first<{
        id: string
        project_id: string
        email: string | null
        role: 'editor' | 'viewer'
        expires_at: number
        revoked: number
        accepted_at: number | null
        created_by: string
      }>()

    if (!invite || invite.revoked || invite.accepted_at || invite.expires_at <= now()) {
      throw new HttpError(403, 'This collaboration invitation is invalid, revoked, or expired.')
    }
    if (invite.email && invite.email.toLowerCase() !== auth.user.email.toLowerCase()) {
      throw new HttpError(403, 'This invitation was issued for a different email address.')
    }
    const project = await env.DB.prepare('SELECT id, name, owner_id FROM projects WHERE id=?')
      .bind(invite.project_id)
      .first<{ id: string; name: string; owner_id: string }>()
    if (!project) throw new HttpError(404, 'The invited site no longer exists.')
    if (project.owner_id === auth.user.id) {
      return json({ projectId: project.id, name: project.name, role: 'owner' })
    }

    const memberCount = await env.DB.prepare('SELECT COUNT(*) count FROM project_members WHERE project_id=?')
      .bind(project.id)
      .first<{ count: number }>()
    if ((memberCount?.count ?? 0) >= MAX_MEMBERS_PER_PROJECT) {
      throw new HttpError(409, 'This site has reached its collaborator limit.')
    }

    // Atomically claim the single-use invite before inserting membership to prevent TOCTOU race redemption.
    const ts = now()
    const claimed = await env.DB.prepare(
      'UPDATE project_invites SET accepted_at=? WHERE token_hash=? AND revoked=0 AND accepted_at IS NULL AND expires_at>? RETURNING id',
    ).bind(ts, tokenHash, ts).first<{ id: string }>()
    if (!claimed) {
      throw new HttpError(403, 'This invitation has already been used or expired.')
    }
    await env.DB.prepare(
      'INSERT INTO project_members(project_id,user_id,role,added_at,added_by) VALUES(?,?,?,?,?) ON CONFLICT(project_id,user_id) DO UPDATE SET role=excluded.role',
    ).bind(project.id, auth.user.id, invite.role, ts, invite.created_by).run()
    return json({ projectId: project.id, name: project.name, role: invite.role })
  }

  // Real-time WebSocket upgrade
  const realtimeMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/realtime$/.exec(path)
  if (realtimeMatch && request.method === 'GET') {
    if (!env.COLLAB_ROOM) throw new HttpError(503, 'Live collaboration room is not configured.')
    const access = await resolveProjectAccess(env, realtimeMatch[1], auth.user.id)
    const stub = env.COLLAB_ROOM.get(env.COLLAB_ROOM.idFromName(access.project.id))
    const headers = new Headers(request.headers)
    headers.set('x-collab-user-id', auth.user.id)
    headers.set('x-collab-user-name', auth.user.name)
    headers.set('x-collab-role', access.role)
    return await stub.fetch(new Request(request.url, { method: 'GET', headers }))
  }

  // List members (and pending invites for owners)
  const membersMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/members$/.exec(path)
  if (membersMatch && request.method === 'GET') {
    const access = await resolveProjectAccess(env, membersMatch[1], auth.user.id)
    const owner = await env.DB.prepare('SELECT id, email, name FROM users WHERE id=?')
      .bind(access.project.owner_id)
      .first<{ id: string; email: string; name: string }>()
    const rows = await env.DB.prepare(
      'SELECT m.user_id id, u.email, u.name, m.role, m.added_at FROM project_members m JOIN users u ON u.id=m.user_id WHERE m.project_id=? ORDER BY m.added_at ASC',
    ).bind(access.project.id).all<{ id: string; email: string; name: string; role: 'editor' | 'viewer'; added_at: number }>()

    const members = [
      ...(owner ? [{ id: owner.id, email: owner.email, name: owner.name, role: 'owner' as const }] : []),
      ...rows.results.map(r => ({ id: r.id, email: r.email, name: r.name, role: r.role })),
    ]

    let invites: Array<{ id: string; email: string | null; role: string; expiresAt: number }> = []
    if (access.role === 'owner') {
      const pending = await env.DB.prepare(
        'SELECT id, email, role, expires_at FROM project_invites WHERE project_id=? AND revoked=0 AND accepted_at IS NULL AND expires_at>? ORDER BY expires_at DESC LIMIT 25',
      ).bind(access.project.id, now()).all<{ id: string; email: string | null; role: string; expires_at: number }>()
      invites = pending.results.map(inv => ({ id: inv.id, email: inv.email, role: inv.role, expiresAt: inv.expires_at }))
    }

    return json({ role: access.role, members, invites })
  }

  // Create collaborator invitation (owner-only)
  const inviteCreateMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/invites$/.exec(path)
  if (inviteCreateMatch && request.method === 'POST') {
    const access = await resolveProjectAccess(env, inviteCreateMatch[1], auth.user.id)
    if (access.role !== 'owner') throw new HttpError(403, 'Only the site owner can invite collaborators.')
    await rate(env, `collab-invite:${auth.user.id}`, 30, 3600)
    const input = await body(request)
    const targetEmail = input.email ? email(input.email) : null
    const role = input.role === 'viewer' ? 'viewer' : input.role === 'editor' ? 'editor' : null
    if (!role) throw new HttpError(400, 'Choose either editor or viewer role.')
    const days = input.days === undefined ? 7 : Number(input.days)
    if (!Number.isSafeInteger(days) || days < 1 || days > 14) {
      throw new HttpError(400, 'Invitations must expire between 1 and 14 days.')
    }
    const token = randomToken()
    const id = crypto.randomUUID()
    const expiresAt = now() + days * 86400
    await env.DB.prepare(
      'INSERT INTO project_invites(token_hash,id,project_id,email,role,expires_at,created_by) VALUES(?,?,?,?,?,?,?)',
    ).bind(await hash(token), id, access.project.id, targetEmail, role, expiresAt, auth.user.id).run()
    return json({ id, code: token, role, email: targetEmail, expiresAt, url: `${origin(env)}/dashboard?collab=${token}` }, 201)
  }

  // Revoke collaborator invitation (owner-only)
  const inviteRevokeMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/invites\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
  if (inviteRevokeMatch && request.method === 'DELETE') {
    const access = await resolveProjectAccess(env, inviteRevokeMatch[1], auth.user.id)
    if (access.role !== 'owner') throw new HttpError(403, 'Only the site owner can revoke invitations.')
    await env.DB.prepare('UPDATE project_invites SET revoked=1 WHERE id=? AND project_id=?')
      .bind(identifier(inviteRevokeMatch[2]), access.project.id)
      .run()
    return json({ revoked: true })
  }

  // Update or remove collaborator member
  const memberTargetMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/members\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
  if (memberTargetMatch) {
    const access = await resolveProjectAccess(env, memberTargetMatch[1], auth.user.id)
    const targetUserId = identifier(memberTargetMatch[2])

    if (request.method === 'PATCH') {
      if (access.role !== 'owner') throw new HttpError(403, 'Only the site owner can change collaborator roles.')
      if (targetUserId === access.project.owner_id) throw new HttpError(400, 'The site owner role cannot be changed.')
      const input = await body(request)
      const nextRole = input.role === 'viewer' ? 'viewer' : input.role === 'editor' ? 'editor' : null
      if (!nextRole) throw new HttpError(400, 'Choose either editor or viewer role.')
      const updated = await env.DB.prepare('UPDATE project_members SET role=? WHERE project_id=? AND user_id=? RETURNING user_id')
        .bind(nextRole, access.project.id, targetUserId)
        .first()
      if (!updated) throw new HttpError(404, 'Collaborator not found on this site.')
      return json({ updated: true, role: nextRole })
    }

    if (request.method === 'DELETE') {
      const isSelfLeave = targetUserId === auth.user.id && access.role !== 'owner'
      if (access.role !== 'owner' && !isSelfLeave) {
        throw new HttpError(403, 'Only the site owner can remove other collaborators.')
      }
      if (targetUserId === access.project.owner_id) {
        throw new HttpError(400, 'The site owner cannot be removed from their own site.')
      }
      const deleted = await env.DB.prepare('DELETE FROM project_members WHERE project_id=? AND user_id=? RETURNING user_id')
        .bind(access.project.id, targetUserId)
        .first()
      if (!deleted) throw new HttpError(404, 'Collaborator not found on this site.')
      await notifyCollabRoom(env, access.project.id, '/internal/revoke', { userId: targetUserId })
      return json({ removed: true })
    }
  }

  // Per-site bounded chat (never exported in public sites)
  const chatMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/chat$/.exec(path)
  if (chatMatch) {
    const access = await resolveProjectAccess(env, chatMatch[1], auth.user.id)

    if (request.method === 'GET') {
      const rows = await env.DB.prepare(
        'SELECT id, user_id, user_name, body, created_at FROM project_chat WHERE project_id=? ORDER BY created_at DESC LIMIT ?',
      ).bind(access.project.id, MAX_CHAT_MESSAGES).all<{ id: string; user_id: string; user_name: string; body: string; created_at: number }>()
      const messages = rows.results.reverse().map(m => ({
        id: m.id,
        userId: m.user_id,
        userName: m.user_name,
        body: m.body,
        createdAt: m.created_at,
      }))
      return json({ messages, maxMessages: MAX_CHAT_MESSAGES })
    }

    if (request.method === 'POST') {
      await rate(env, `collab-chat:${auth.user.id}`, 60, 600)
      const input = await body(request, 4096)
      const text = typeof input.body === 'string' ? input.body.trim() : ''
      if (!text || text.length > MAX_CHAT_LENGTH) {
        throw new HttpError(400, `Chat messages must be 1–${MAX_CHAT_LENGTH} characters.`)
      }
      const id = crypto.randomUUID()
      const createdAt = now()
      await env.DB.batch([
        env.DB.prepare('INSERT INTO project_chat(id,project_id,user_id,user_name,body,created_at) VALUES(?,?,?,?,?,?)')
          .bind(id, access.project.id, auth.user.id, auth.user.name, text, createdAt),
        env.DB.prepare(
          'DELETE FROM project_chat WHERE project_id=? AND id NOT IN (SELECT id FROM project_chat WHERE project_id=? ORDER BY created_at DESC, rowid DESC LIMIT ?)',
        ).bind(access.project.id, access.project.id, MAX_CHAT_MESSAGES),
      ])
      const message = { id, userId: auth.user.id, userName: auth.user.name, body: text, createdAt }
      await notifyCollabRoom(env, access.project.id, '/internal/chat', { message })
      return json({ message }, 201)
    }
  }

  return null
}
