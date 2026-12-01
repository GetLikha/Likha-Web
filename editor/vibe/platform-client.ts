// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { ProjectListing, ProjectRecord, ProjectRepository, ProjectStore, ConflictError } from './project-store'
import { validateProject } from './project-format'
import { projectSummary } from './dashboard-data'
export interface PlatformConfig {
  mode: 'local' | 'cloud'
  emailEnabled: boolean
  googleEnabled: boolean
  registrationMode?: string
  limits?: { projectBytes: number; historyVersions: number; sitesPerUser: number }
}
export interface Account { id: string; name: string; email: string; role: 'admin' | 'user'; googleLinked: boolean }
let config: PlatformConfig | undefined
let account: Account | undefined
let csrf = ''
export function currentAccount() { return account }
export async function platform(): Promise<PlatformConfig> {
  if (config) return config
  let response: Response
  try { response = await fetch('/api/config', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000) }) }
  catch { throw new Error('The workspace service could not be reached. Check your connection and retry; no saved project was changed.') }
  if (response.status === 404 || (response.ok && response.headers.get('content-type')?.includes('text/html'))) {
    // Static Pages can serve the homepage as its missing-path fallback.
    config = { mode: 'local', emailEnabled: false, googleEnabled: false }
  } else {
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('The account service is unavailable or misconfigured. Retry before opening cloud projects.')
    const value = await response.json()
    if (value.mode !== 'cloud' || typeof value.emailEnabled !== 'boolean' || typeof value.googleEnabled !== 'boolean') throw new Error('The workspace service returned an unsupported configuration.')
    config = value as PlatformConfig
  }
  return config
}
export async function api(path: string, method = 'GET', value?: unknown): Promise<any> {
  let response: Response
  try { response = await fetch(path, {
    method, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { ...(value === undefined ? {} : { 'Content-Type': 'application/json' }), ...(csrf ? { 'X-Vibe-Csrf': csrf } : {}), ...(account ? { 'X-Vibe-Account': account.id } : {}) },
    ...(value === undefined ? {} : { body: JSON.stringify(value) }),
  }) } catch { throw new Error('Could not reach the workspace service. Keep this page open and download a backup before retrying.') }
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('The workspace service did not return project data. Your current edits remain open.')
  const result = await response.json()
  if (!response.ok) {
    if (response.status === 409) { const conflict = new ConflictError(); conflict.message = result.error || conflict.message; throw conflict }
    if (response.status === 401) throw new Error('Your session expired. Download your unsaved work, then sign in again in another tab.')
    throw new Error(result.error || 'The operation failed. Your current edits remain open.')
  }
  return result
}
function listing(value: ProjectListing): ProjectListing {
  if (!value || typeof value.id !== 'string' || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 120 || !Number.isSafeInteger(value.revision) || value.revision < 1 || !Number.isFinite(Date.parse(value.updatedAt))) throw new Error('The service returned an invalid project record. Keep your backup.')
  return value
}
function project(value: ProjectRecord): ProjectRecord { listing(value); validateProject(value.data); return value }
class CloudProjectStore implements ProjectRepository {
  readonly kind = 'cloud' as const
  readonly savedLabel = 'Saved to your workspace'
  readonly historyVersions = 10
  async list(): Promise<ProjectListing[]> {
    const result = await api('/api/projects')
    if (!Array.isArray(result.projects)) throw new Error('The service returned an invalid site list.')
    return result.projects.map(listing)
  }
  async get(id: string): Promise<ProjectRecord | undefined> {
    return project((await api(`/api/projects/${encodeURIComponent(id)}`)).project)
  }
  async history(id: string): Promise<ProjectListing[]> {
    const result = await api(`/api/projects/${encodeURIComponent(id)}/history`)
    if (!Array.isArray(result.versions)) throw new Error('The service returned an invalid version list.')
    return result.versions.map(listing)
  }
  async version(id: string, revision: number): Promise<ProjectRecord | undefined> { return project((await api(`/api/projects/${encodeURIComponent(id)}/versions/${revision}`)).project) }
  async save(record: ProjectRecord, expectedRevision: number): Promise<ProjectRecord> {
    validateProject(record.data)
    try { return project((await api(`/api/projects/${encodeURIComponent(record.id)}`, 'PUT', { name: record.name, data: record.data, summary: projectSummary(record), expectedRevision })).project) }
    catch (error) {
      if (error instanceof ConflictError) {
        // A timed-out response may have committed. A retry can acknowledge that
        // exact next version, but must never replace a different writer's work.
        try {
          const saved = await this.get(record.id)
          if (saved && saved.revision === expectedRevision + 1 && saved.name === record.name && JSON.stringify(saved.data) === JSON.stringify(record.data)) return saved
        } catch { /* retain the original conflict rather than masking it */ }
      }
      throw error
    }
  }
  async remove(id: string, expectedRevision: number) { await api(`/api/projects/${encodeURIComponent(id)}`, 'DELETE', { expectedRevision }) }
  async close() { /* no client database to close */ }
}
export async function openRepository(): Promise<ProjectRepository> {
  const settings = await platform()
  if (settings.mode === 'local') return new ProjectStore()
  const response = await fetch('/api/session', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(10000) })
  if (response.status === 401) { location.replace('/signin'); throw new Error('Sign in to open your workspace.') }
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('The account service could not open your session. Retry shortly.')
  const value = await response.json()
  if (!value.user || typeof value.user.id !== 'string' || typeof value.csrf !== 'string' || !value.csrf) throw new Error('The service returned an invalid session.')
  account = value.user; csrf = value.csrf
  return new CloudProjectStore()
}
export async function signOut() { await api('/api/auth/logout', 'POST', {}); account = undefined; csrf = ''; location.assign('/signin') }
