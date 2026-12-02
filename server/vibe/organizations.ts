/**
 * @fileoverview Multi-workspace Organization management and granular member
 * permissions for Likha Web Cloud Workspace Edition.
 *
 * Users can create and switch between isolated Organization workspaces, each
 * with its own projects, members (`owner`, `admin`, `editor`, `viewer`),
 * granular permission flags (`can_publish`, `can_invite`, `can_delete_sites`),
 * and expiring/revocable invitations. Engineered to stay strictly on the
 * Cloudflare D1 Free Tier with tight per-user and per-org caps.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { Authenticated, Env, HttpError, body, email, identifier, json, limit, now } from './types'
import { hash, origin, randomToken } from './crypto'
import { rate, requireFresh } from './session'

const MAX_ORGS_PER_USER = 3
const MAX_MEMBERS_PER_ORG = 20

export type OrgRole = 'owner' | 'admin' | 'editor' | 'viewer'

export interface OrgMembership {
  orgId: string
  orgName: string
  orgSlug: string
  role: OrgRole
  canPublish: boolean
  canInvite: boolean
  canDeleteSites: boolean
}

interface OrgMemberRow {
  org_id: string
  org_name: string
  org_slug: string
  role: OrgRole
  can_publish: number
  can_invite: number
  can_delete_sites: number
}

function slugifyOrg(name: string): string {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
  return base || 'org'
}

/**
 * Resolves the authenticated user's membership and effective granular
 * permissions in an organization, or returns `null` if not a member.
 */
export async function resolveOrgMembership(env: Env, orgId: string, userId: string): Promise<OrgMembership | null> {
  const row = await env.DB.prepare(
    `SELECT o.id org_id, o.name org_name, o.slug org_slug, m.role, m.can_publish, m.can_invite, m.can_delete_sites
     FROM organization_members m
     JOIN organizations o ON o.id = m.org_id
     WHERE m.org_id=? AND m.user_id=?`,
  ).bind(identifier(orgId), userId).first<OrgMemberRow>()
  if (!row) return null
  const elevated = row.role === 'owner' || row.role === 'admin'
  return {
    orgId: row.org_id,
    orgName: row.org_name,
    orgSlug: row.org_slug,
    role: row.role,
    canPublish: elevated || (row.role === 'editor' && row.can_publish === 1),
    canInvite: elevated || row.can_invite === 1,
    canDeleteSites: elevated || (row.role === 'editor' && row.can_delete_sites === 1),
  }
}

/**
 * Handles all `/api/orgs*` endpoints, returning `null` if `path` does not match.
 */
export async function handleOrgRequest(request: Request, env: Env, auth: Authenticated, path: string): Promise<Response | null> {
  // List all organizations for the current user
  if (path === '/api/orgs' && request.method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT o.id org_id, o.name org_name, o.slug org_slug, m.role, m.can_publish, m.can_invite, m.can_delete_sites,
              (SELECT COUNT(*) FROM projects p WHERE p.org_id = o.id) site_count
       FROM organization_members m
       JOIN organizations o ON o.id = m.org_id
       WHERE m.user_id=?
       ORDER BY o.created_at DESC
       LIMIT 20`,
    ).bind(auth.user.id).all<OrgMemberRow & { site_count: number }>()

    const organizations = rows.results.map(r => {
      const elevated = r.role === 'owner' || r.role === 'admin'
      return {
        id: r.org_id,
        name: r.org_name,
        slug: r.org_slug,
        role: r.role,
        canPublish: elevated || (r.role === 'editor' && r.can_publish === 1),
        canInvite: elevated || r.can_invite === 1,
        canDeleteSites: elevated || (r.role === 'editor' && r.can_delete_sites === 1),
        siteCount: r.site_count,
      }
    })
    return json({ organizations, maxOrgsPerUser: MAX_ORGS_PER_USER })
  }

  // Create a new organization
  if (path === '/api/orgs' && request.method === 'POST') {
    await rate(env, `org-create:${auth.user.id}`, 10, 3600)
    const input = await body(request)
    const name = typeof input.name === 'string' ? input.name.trim() : ''
    if (!name || name.length > 80) throw new HttpError(400, 'Organization name must be 1–80 characters.')

    const ownedCount = await env.DB.prepare('SELECT COUNT(*) count FROM organizations WHERE created_by=?')
      .bind(auth.user.id)
      .first<{ count: number }>()
    if ((ownedCount?.count ?? 0) >= MAX_ORGS_PER_USER) {
      throw new HttpError(409, `This free-tier edition allows up to ${MAX_ORGS_PER_USER} organizations per account.`)
    }

    const id = crypto.randomUUID()
    const slug = `${slugifyOrg(name)}-${id.slice(0, 6)}`
    const ts = now()
    await env.DB.batch([
      env.DB.prepare('INSERT INTO organizations(id,name,slug,created_by,created_at) VALUES(?,?,?,?,?)')
        .bind(id, name, slug, auth.user.id, ts),
      env.DB.prepare(
        'INSERT INTO organization_members(org_id,user_id,role,can_publish,can_invite,can_delete_sites,added_at,added_by) VALUES(?,?,?,?,?,?,?,?)',
      ).bind(id, auth.user.id, 'owner', 1, 1, 1, ts, auth.user.id),
    ])
    return json({
      organization: {
        id,
        name,
        slug,
        role: 'owner' as const,
        canPublish: true,
        canInvite: true,
        canDeleteSites: true,
        siteCount: 0,
      },
    }, 201)
  }

  // Accept an organization invitation
  if (path === '/api/orgs/invites/accept' && request.method === 'POST') {
    await rate(env, `org-invite-accept:${auth.user.id}`, 30, 3600)
    const input = await body(request)
    const rawCode = typeof input.code === 'string' ? input.code.trim() : ''
    if (!/^[a-zA-Z0-9_-]{20,120}$/.test(rawCode)) {
      throw new HttpError(400, 'Enter a valid organization invitation code.')
    }
    const tokenHash = await hash(rawCode)
    const invite = await env.DB.prepare('SELECT * FROM organization_invites WHERE token_hash=?')
      .bind(tokenHash)
      .first<{
        id: string
        org_id: string
        email: string | null
        role: 'admin' | 'editor' | 'viewer'
        can_publish: number
        can_invite: number
        can_delete_sites: number
        expires_at: number
        revoked: number
        accepted_at: number | null
        created_by: string
      }>()

    if (!invite || invite.revoked || invite.accepted_at || invite.expires_at <= now()) {
      throw new HttpError(403, 'This organization invitation is invalid, revoked, or expired.')
    }
    if (invite.email && invite.email.toLowerCase() !== auth.user.email.toLowerCase()) {
      throw new HttpError(403, 'This invitation was issued for a different email address.')
    }
    const org = await env.DB.prepare('SELECT id, name FROM organizations WHERE id=?')
      .bind(invite.org_id)
      .first<{ id: string; name: string }>()
    if (!org) throw new HttpError(404, 'Organization no longer exists.')

    const countRow = await env.DB.prepare('SELECT COUNT(*) count FROM organization_members WHERE org_id=?')
      .bind(org.id)
      .first<{ count: number }>()
    if ((countRow?.count ?? 0) >= MAX_MEMBERS_PER_ORG) {
      throw new HttpError(409, 'This organization has reached its member limit.')
    }

    // Atomically claim the single-use invite before inserting organization membership to prevent TOCTOU race redemption.
    const ts = now()
    const claimed = await env.DB.prepare(
      'UPDATE organization_invites SET accepted_at=? WHERE token_hash=? AND revoked=0 AND accepted_at IS NULL AND expires_at>? RETURNING id',
    ).bind(ts, tokenHash, ts).first<{ id: string }>()
    if (!claimed) {
      throw new HttpError(403, 'This invitation has already been used or expired.')
    }
    await env.DB.prepare(
      `INSERT INTO organization_members(org_id,user_id,role,can_publish,can_invite,can_delete_sites,added_at,added_by)
       VALUES(?,?,?,?,?,?,?,?)
       ON CONFLICT(org_id,user_id) DO UPDATE SET
         role = CASE WHEN organization_members.role='owner' THEN 'owner' ELSE excluded.role END,
         can_publish = excluded.can_publish,
         can_invite = excluded.can_invite,
         can_delete_sites = excluded.can_delete_sites`,
    ).bind(org.id, auth.user.id, invite.role, invite.can_publish, invite.can_invite, invite.can_delete_sites, ts, invite.created_by).run()
    return json({ orgId: org.id, name: org.name, role: invite.role })
  }

  // Delete an organization (owner-only + fresh sign-in)
  const deleteOrgMatch = /^\/api\/orgs\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
  if (deleteOrgMatch && request.method === 'DELETE') {
    const member = await resolveOrgMembership(env, deleteOrgMatch[1], auth.user.id)
    if (!member) throw new HttpError(404, 'Organization not found.')
    if (member.role !== 'owner') throw new HttpError(403, 'Only the organization owner can delete this organization.')
    requireFresh(auth)
    await env.DB.prepare('DELETE FROM organizations WHERE id=?').bind(member.orgId).run()
    return json({ deleted: true })
  }

  // List organization members & pending invites
  const membersMatch = /^\/api\/orgs\/([a-zA-Z0-9_-]{1,100})\/members$/.exec(path)
  if (membersMatch && request.method === 'GET') {
    const membership = await resolveOrgMembership(env, membersMatch[1], auth.user.id)
    if (!membership) throw new HttpError(404, 'Organization not found.')
    const rows = await env.DB.prepare(
      `SELECT m.user_id id, u.email, u.name, m.role, m.can_publish, m.can_invite, m.can_delete_sites
       FROM organization_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.org_id=?
       ORDER BY m.added_at ASC`,
    ).bind(membership.orgId).all<{
      id: string
      email: string
      name: string
      role: OrgRole
      can_publish: number
      can_invite: number
      can_delete_sites: number
    }>()

    const members = rows.results.map(r => {
      const elevated = r.role === 'owner' || r.role === 'admin'
      return {
        id: r.id,
        email: r.email,
        name: r.name,
        role: r.role,
        canPublish: elevated || (r.role === 'editor' && r.can_publish === 1),
        canInvite: elevated || r.can_invite === 1,
        canDeleteSites: elevated || (r.role === 'editor' && r.can_delete_sites === 1),
      }
    })

    let invites: Array<{ id: string; email: string | null; role: string; canPublish: boolean; expiresAt: number }> = []
    if (membership.canInvite) {
      const pending = await env.DB.prepare(
        'SELECT id, email, role, can_publish, expires_at FROM organization_invites WHERE org_id=? AND revoked=0 AND accepted_at IS NULL AND expires_at>? ORDER BY expires_at DESC LIMIT 25',
      ).bind(membership.orgId, now()).all<{ id: string; email: string | null; role: string; can_publish: number; expires_at: number }>()
      invites = pending.results.map(i => ({
        id: i.id,
        email: i.email,
        role: i.role,
        canPublish: i.role === 'admin' || i.can_publish === 1,
        expiresAt: i.expires_at,
      }))
    }

    return json({ membership, members, invites })
  }

  // Create organization invitation
  const inviteCreateMatch = /^\/api\/orgs\/([a-zA-Z0-9_-]{1,100})\/invites$/.exec(path)
  if (inviteCreateMatch && request.method === 'POST') {
    const membership = await resolveOrgMembership(env, inviteCreateMatch[1], auth.user.id)
    if (!membership) throw new HttpError(404, 'Organization not found.')
    if (!membership.canInvite) throw new HttpError(403, 'You do not have permission to invite members to this organization.')
    await rate(env, `org-invite:${auth.user.id}`, 30, 3600)

    const input = await body(request)
    const targetEmail = input.email ? email(input.email) : null
    const role = input.role === 'admin' || input.role === 'editor' || input.role === 'viewer' ? input.role : null
    if (!role) throw new HttpError(400, 'Choose admin, editor, or viewer role.')
    if (role === 'admin' && membership.role !== 'owner') {
      throw new HttpError(403, 'Only the organization owner can invite new administrators.')
    }
    const days = input.days === undefined ? 7 : Number(input.days)
    if (!Number.isSafeInteger(days) || days < 1 || days > 14) {
      throw new HttpError(400, 'Invitations must expire between 1 and 14 days.')
    }
    const canPublish = role === 'admin' || (role === 'editor' && Boolean(input.canPublish)) ? 1 : 0
    const canInvite = role === 'admin' || (membership.role === 'owner' && Boolean(input.canInvite)) ? 1 : 0
    const canDeleteSites = role === 'admin' || (role === 'editor' && Boolean(input.canDeleteSites)) ? 1 : 0

    const token = randomToken()
    const id = crypto.randomUUID()
    const expiresAt = now() + days * 86400
    await env.DB.prepare(
      'INSERT INTO organization_invites(token_hash,id,org_id,email,role,can_publish,can_invite,can_delete_sites,expires_at,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)',
    ).bind(await hash(token), id, membership.orgId, targetEmail, role, canPublish, canInvite, canDeleteSites, expiresAt, auth.user.id).run()

    const inviteUrl = `${origin(env)}/dashboard?org_invite=${token}`
    let emailed = false
    if (targetEmail && env.BREVO_API_KEY && env.EMAIL_FROM) {
      try {
        await rate(env, 'email-start:global', limit(env.EMAIL_DAILY_LIMIT, 50, 50), 86400)
        const safeOrgName = membership.orgName.replace(/[\r\n]+/g, ' ').slice(0, 80)
        const safeInviter = auth.user.name.replace(/[\r\n]+/g, ' ').slice(0, 80)
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': env.BREVO_API_KEY,
            'Content-Type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify({
            sender: { email: email(env.EMAIL_FROM), name: 'Likha Web' },
            to: [{ email: targetEmail }],
            subject: `You’re invited to join ${safeOrgName} on Likha Web`,
            textContent: `${safeInviter} invited you to join the "${safeOrgName}" organization on Likha Web as a ${role}.\n\nOpen this private link within ${days} day${days === 1 ? '' : 's'} to accept:\n${inviteUrl}\n\nIf you weren’t expecting this invitation, you can safely ignore this email.`,
          }),
          signal: AbortSignal.timeout(8000),
        })
        emailed = res.ok
      } catch {
        // Fall back cleanly to copy-link if the daily email cap is reached or Brevo fails.
        emailed = false
      }
    }

    return json({
      id,
      code: token,
      role,
      email: targetEmail,
      canPublish: canPublish === 1,
      canInvite: canInvite === 1,
      canDeleteSites: canDeleteSites === 1,
      expiresAt,
      url: inviteUrl,
      emailed,
    }, 201)
  }

  // Revoke organization invitation
  const inviteRevokeMatch = /^\/api\/orgs\/([a-zA-Z0-9_-]{1,100})\/invites\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
  if (inviteRevokeMatch && request.method === 'DELETE') {
    const membership = await resolveOrgMembership(env, inviteRevokeMatch[1], auth.user.id)
    if (!membership) throw new HttpError(404, 'Organization not found.')
    if (!membership.canInvite) throw new HttpError(403, 'You do not have permission to revoke invitations.')
    await env.DB.prepare('UPDATE organization_invites SET revoked=1 WHERE id=? AND org_id=?')
      .bind(identifier(inviteRevokeMatch[2]), membership.orgId)
      .run()
    return json({ revoked: true })
  }

  // Update member role & granular permissions, or remove member
  const memberTargetMatch = /^\/api\/orgs\/([a-zA-Z0-9_-]{1,100})\/members\/([a-zA-Z0-9_-]{1,100})$/.exec(path)
  if (memberTargetMatch) {
    const membership = await resolveOrgMembership(env, memberTargetMatch[1], auth.user.id)
    if (!membership) throw new HttpError(404, 'Organization not found.')
    const targetUserId = identifier(memberTargetMatch[2])

    const target = await env.DB.prepare('SELECT role FROM organization_members WHERE org_id=? AND user_id=?')
      .bind(membership.orgId, targetUserId)
      .first<{ role: OrgRole }>()
    if (!target) throw new HttpError(404, 'Member not found in this organization.')

    if (request.method === 'PATCH') {
      if (membership.role !== 'owner' && membership.role !== 'admin') {
        throw new HttpError(403, 'Only organization owners and admins can manage member permissions.')
      }
      if (target.role === 'owner') throw new HttpError(403, 'The organization owner cannot be modified.')
      if (membership.role === 'admin' && target.role === 'admin') {
        throw new HttpError(403, 'Only the organization owner can modify other administrators.')
      }
      const input = await body(request)
      const nextRole = input.role === 'admin' || input.role === 'editor' || input.role === 'viewer' ? input.role : target.role
      if (nextRole === 'admin' && membership.role !== 'owner') {
        throw new HttpError(403, 'Only the organization owner can promote members to administrator.')
      }
      const canPublish = nextRole === 'admin' || (nextRole === 'editor' && Boolean(input.canPublish)) ? 1 : 0
      const canInvite = nextRole === 'admin' || (membership.role === 'owner' && Boolean(input.canInvite)) ? 1 : 0
      const canDeleteSites = nextRole === 'admin' || (nextRole === 'editor' && Boolean(input.canDeleteSites)) ? 1 : 0

      await env.DB.prepare(
        'UPDATE organization_members SET role=?, can_publish=?, can_invite=?, can_delete_sites=? WHERE org_id=? AND user_id=?',
      ).bind(nextRole, canPublish, canInvite, canDeleteSites, membership.orgId, targetUserId).run()
      return json({
        updated: true,
        role: nextRole,
        canPublish: canPublish === 1,
        canInvite: canInvite === 1,
        canDeleteSites: canDeleteSites === 1,
      })
    }

    if (request.method === 'DELETE') {
      const isSelfLeave = targetUserId === auth.user.id && target.role !== 'owner'
      const canRemove =
        isSelfLeave
        || (membership.role === 'owner' && target.role !== 'owner')
        || (membership.role === 'admin' && (target.role === 'editor' || target.role === 'viewer'))
      if (!canRemove) {
        throw new HttpError(403, 'You do not have permission to remove this member.')
      }
      await env.DB.prepare('DELETE FROM organization_members WHERE org_id=? AND user_id=?')
        .bind(membership.orgId, targetUserId)
        .run()
      return json({ removed: true })
    }
  }

  return null
}
