/**
 * @fileoverview Typed browser client for Likha Web Organizations, provider
 * connections (GitHub & Cloudflare Pages), and Direct Publishing.
 *
 * Converts a `buildSiteArchive()` ZIP buffer directly into the validated static
 * file map expected by `POST /api/projects/:id/publish` so direct publishing
 * shares 100% of Likha Web's hardened static export output (zero drafts, zero
 * editable JSON, least-privilege `_headers` CSP).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { api } from './platform-client'

export type OrgRole = 'owner' | 'admin' | 'editor' | 'viewer'

export interface OrganizationSummary {
  id: string
  name: string
  slug: string
  role: OrgRole
  canPublish: boolean
  canInvite: boolean
  canDeleteSites: boolean
  siteCount: number
}

export interface OrganizationMember {
  id: string
  email: string
  name: string
  role: OrgRole
  canPublish: boolean
  canInvite: boolean
  canDeleteSites: boolean
}

export interface OrganizationInvite {
  id: string
  email: string | null
  role: 'admin' | 'editor' | 'viewer'
  canPublish: boolean
  expiresAt: number
}

export interface ProviderConnections {
  github: { connected: boolean; accountLabel?: string; scopes?: string; updatedAt?: number }
  cloudflare: { connected: boolean; accountLabel?: string; accountId?: string; updatedAt?: number }
}

export interface PublishTarget {
  provider: 'github' | 'cloudflare'
  owner: string
  repo: string
  branch: string
  project: string
  customDomain: string
  updatedAt: number
}

export interface DeploymentRecord {
  id: string
  provider: 'github' | 'cloudflare'
  status: 'queued' | 'building' | 'live' | 'failed'
  url: string
  commitSha: string
  errorMessage: string
  createdAt: number
  completedAt: number | null
}

export interface PublishFileMap {
  [path: string]: { content: string; encoding: 'utf-8' | 'base64' }
}

/** Lists all organizations the authenticated user belongs to. */
export async function listOrganizations(): Promise<{ organizations: OrganizationSummary[]; maxOrgsPerUser: number }> {
  return await api('/api/orgs')
}

/** Creates a new Penpot/Canva-style organization workspace. */
export async function createOrganization(name: string): Promise<{ organization: OrganizationSummary }> {
  return await api('/api/orgs', 'POST', { name })
}

/** Lists members and pending invites for an organization. */
export async function listOrganizationMembers(orgId: string): Promise<{
  membership: OrganizationSummary
  members: OrganizationMember[]
  invites: OrganizationInvite[]
}> {
  return await api(`/api/orgs/${encodeURIComponent(orgId)}/members`)
}

/** Creates an expiring organization invitation with role and granular permissions. */
export async function createOrganizationInvite(
  orgId: string,
  payload: { email?: string; role: 'admin' | 'editor' | 'viewer'; canPublish?: boolean; canInvite?: boolean; canDeleteSites?: boolean; days?: number },
): Promise<{ id: string; code: string; url: string; role: string; expiresAt: number; emailed: boolean }> {
  return await api(`/api/orgs/${encodeURIComponent(orgId)}/invites`, 'POST', payload)
}

/** Revokes a pending organization invitation. */
export async function revokeOrganizationInvite(orgId: string, inviteId: string): Promise<void> {
  await api(`/api/orgs/${encodeURIComponent(orgId)}/invites/${encodeURIComponent(inviteId)}`, 'DELETE')
}

/** Accepts an organization invitation token. */
export async function acceptOrganizationInvite(code: string): Promise<{ orgId: string; name: string; role: string }> {
  return await api('/api/orgs/invites/accept', 'POST', { code })
}

/** Updates an organization member's role and granular permissions. */
export async function updateOrganizationMember(
  orgId: string,
  userId: string,
  payload: { role: 'admin' | 'editor' | 'viewer'; canPublish?: boolean; canInvite?: boolean; canDeleteSites?: boolean },
): Promise<void> {
  await api(`/api/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(userId)}`, 'PATCH', payload)
}

/** Removes a member from an organization (or leaves if self). */
export async function removeOrganizationMember(orgId: string, userId: string): Promise<void> {
  await api(`/api/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(userId)}`, 'DELETE')
}

/** Lists GitHub & Cloudflare Pages connection statuses (never returns raw tokens). */
export async function getProviderConnections(): Promise<ProviderConnections> {
  return await api('/api/connections')
}

/** Connects a scoped Cloudflare Pages API token + Account ID. */
export async function connectCloudflarePages(accountId: string, apiToken: string, label?: string): Promise<void> {
  await api('/api/connections/cloudflare', 'POST', { accountId, apiToken, label })
}

/** Disconnects a saved GitHub or Cloudflare Pages provider token. */
export async function disconnectProvider(provider: 'github' | 'cloudflare'): Promise<void> {
  await api(`/api/connections/${provider}`, 'DELETE')
}

/** Lists the connected user's personal GitHub account, GitHub Organizations, and repos. */
export async function listGitHubTargets(): Promise<{
  account: string
  organizations: string[]
  repositories: Array<{ fullName: string; owner: string; name: string; defaultBranch: string; private: boolean }>
}> {
  return await api('/api/publishing/github/targets')
}

/** Creates a new GitHub repository under the user's personal account or a GitHub Organization. */
export async function createGitHubRepo(payload: { name: string; org?: string; private?: boolean }): Promise<{
  repository: { fullName: string; owner: string; name: string; defaultBranch: string }
}> {
  return await api('/api/publishing/github/repos', 'POST', payload)
}

/** Reads the saved publishing target for a site. */
export async function getPublishTarget(projectId: string): Promise<{ canPublish: boolean; target: PublishTarget | null }> {
  return await api(`/api/projects/${encodeURIComponent(projectId)}/publish-target`)
}

/** Saves the publishing target configuration for a site. */
export async function savePublishTarget(
  projectId: string,
  payload: { provider: 'github' | 'cloudflare'; owner?: string; repo?: string; branch?: string; project?: string; customDomain?: string },
): Promise<{ target: PublishTarget }> {
  return await api(`/api/projects/${encodeURIComponent(projectId)}/publish-target`, 'PUT', payload)
}

/** Publishes a validated static file bundle directly to the site's configured target. */
export async function publishSiteBundle(projectId: string, files: PublishFileMap): Promise<{ deployment: DeploymentRecord }> {
  return await api(`/api/projects/${encodeURIComponent(projectId)}/publish`, 'POST', { files })
}

/** Lists recent deployments (up to 20) for a site. */
export async function listDeployments(projectId: string): Promise<{ deployments: DeploymentRecord[] }> {
  return await api(`/api/projects/${encodeURIComponent(projectId)}/deployments`)
}

const BINARY_EXT_RE = /\.(png|jpe?g|webp|gif)$/i

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
  return btoa(binary)
}

/**
 * Unpacks a `buildSiteArchive()` ZIP buffer into the JSON-serializable static
 * file map expected by `POST /api/projects/:id/publish`.
 */
export async function zipBytesToPublishFiles(zipBytes: Uint8Array): Promise<PublishFileMap> {
  const { unzipSync, strFromU8 } = await import('fflate')
  const entries = unzipSync(zipBytes)
  const files: PublishFileMap = {}
  for (const [name, data] of Object.entries(entries)) {
    if (BINARY_EXT_RE.test(name)) {
      files[name] = { content: bytesToBase64(data), encoding: 'base64' }
    } else {
      files[name] = { content: strFromU8(data), encoding: 'utf-8' }
    }
  }
  return files
}
