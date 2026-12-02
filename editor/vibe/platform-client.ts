/**
 * @fileoverview Storage & API client adapter that switches automatically between
 * browser-local IndexedDB (`ProjectStore`) and the optional same-origin
 * Cloudflare Worker + D1 cloud backend (`CloudProjectStore`).
 *
 * Enforces CSRF (`X-Vibe-Csrf`), active-account consistency (`X-Vibe-Account`),
 * and optimistic-concurrency conflict recovery on network timeouts.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { ProjectListing, ProjectRecord, ProjectRepository, ProjectStore, ConflictError } from './project-store'
import { projectSummary } from './dashboard-data'
import { inferErrorCode, isLikhaErrorCode, LikhaError } from './shared/error-codes'

export interface PlatformConfig {
  mode: 'local' | 'cloud'
  emailEnabled: boolean
  googleEnabled: boolean
  githubEnabled?: boolean
  publishingEnabled?: boolean
  organizationsEnabled?: boolean
  registrationMode?: string
  limits?: { projectBytes: number; historyVersions: number; sitesPerUser: number }
}

export interface Account {
  id: string
  name: string
  email: string
  role: 'admin' | 'user'
  googleLinked: boolean
  githubLinked?: boolean
}

let config: PlatformConfig | undefined
let account: Account | undefined
let csrf = ''

/** Returns the currently authenticated cloud account, or `undefined` in local mode. */
export function currentAccount(): Account | undefined {
  return account
}

/**
 * Probes `/api/config` once per page load to detect whether the deployment is
 * running in static browser-local mode or backed by the Cloudflare Worker API.
 */
export async function platform(): Promise<PlatformConfig> {
  if (config) return config
  let response: Response
  try {
    response = await fetch('/api/config', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new Error('The workspace service could not be reached. Check your connection and retry; no saved project was changed.')
  }
  if (response.status === 404 || (response.ok && response.headers.get('content-type')?.includes('text/html'))) {
    // Static Pages can serve the homepage as its missing-path fallback.
    config = { mode: 'local', emailEnabled: false, googleEnabled: false }
  } else {
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('The account service is unavailable or misconfigured. Retry before opening cloud projects.')
    }
    const value = await response.json() as Partial<PlatformConfig>
    if (value.mode !== 'cloud' || typeof value.emailEnabled !== 'boolean' || typeof value.googleEnabled !== 'boolean') {
      throw new Error('The workspace service returned an unsupported configuration.')
    }
    config = value as PlatformConfig
  }
  return config
}

/**
 * Issues a same-origin JSON request to the Cloudflare Worker API, attaching
 * CSRF and active-account headers and normalizing 401/409/error responses.
 */
export async function api<T = Record<string, unknown>>(
  path: string,
  method = 'GET',
  value?: unknown,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
      headers: {
        ...(value === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(csrf ? { 'X-Vibe-Csrf': csrf } : {}),
        ...(account ? { 'X-Vibe-Account': account.id } : {}),
      },
      ...(value === undefined ? {} : { body: JSON.stringify(value) }),
    })
  } catch {
    throw new LikhaError(
      'Could not reach the workspace service. Keep this page open and download a backup before retrying.',
      'LW-NET-701',
      { httpStatus: 0 },
    )
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new LikhaError(
      'The workspace service did not return project data. Your current edits remain open.',
      'LW-NET-702',
      { httpStatus: response.status },
    )
  }
  const result = await response.json() as Record<string, unknown>
  if (!response.ok) {
    const errorMessage = typeof result.error === 'string' ? result.error : ''
    const refId = typeof result.refId === 'string' ? result.refId : undefined
    const errorCode = isLikhaErrorCode(result.errorCode)
      ? result.errorCode
      : inferErrorCode(response.status, errorMessage, path)
    if (response.status === 409) {
      const conflict = new ConflictError()
      conflict.message = errorMessage || conflict.message
      throw conflict
    }
    if (response.status === 401) {
      throw new LikhaError(
        'Your session expired. Download your unsaved work, then sign in again in another tab.',
        errorCode,
        { refId, httpStatus: 401 },
      )
    }
    throw new LikhaError(
      errorMessage || 'The operation failed. Your current edits remain open.',
      errorCode,
      { refId, httpStatus: response.status },
    )
  }
  return result as T
}

function listing(value: ProjectListing): ProjectListing {
  if (
    !value ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    value.name.length > 120 ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    !Number.isFinite(Date.parse(value.updatedAt))
  ) {
    throw new Error('The service returned an invalid project record. Keep your backup.')
  }
  return value
}

async function assertValidProject(data: unknown): Promise<void> {
  const format = await import('./project-format')
  const validate: (value: unknown) => void = format.validateProject
  validate(data)
}

async function project(value: ProjectRecord): Promise<ProjectRecord> {
  listing(value)
  await assertValidProject(value.data)
  return value
}

class CloudProjectStore implements ProjectRepository {
  readonly kind = 'cloud' as const
  readonly savedLabel = 'Saved to your workspace'
  readonly historyVersions = 10

  async list(): Promise<ProjectListing[]> {
    const result = await api<{ projects?: ProjectListing[] }>('/api/projects')
    if (!Array.isArray(result.projects)) throw new Error('The service returned an invalid site list.')
    return result.projects.map(listing)
  }

  async get(id: string): Promise<ProjectRecord | undefined> {
    const result = await api<{ project: ProjectRecord }>(`/api/projects/${encodeURIComponent(id)}`)
    return project(result.project)
  }

  async history(id: string): Promise<ProjectListing[]> {
    const result = await api<{ versions?: ProjectListing[] }>(`/api/projects/${encodeURIComponent(id)}/history`)
    if (!Array.isArray(result.versions)) throw new Error('The service returned an invalid version list.')
    return result.versions.map(listing)
  }

  async version(id: string, revision: number): Promise<ProjectRecord | undefined> {
    const result = await api<{ project: ProjectRecord }>(`/api/projects/${encodeURIComponent(id)}/versions/${revision}`)
    return project(result.project)
  }

  async save(record: ProjectRecord, expectedRevision: number): Promise<ProjectRecord> {
    await assertValidProject(record.data)
    try {
      const result = await api<{ project: ProjectRecord }>(
        `/api/projects/${encodeURIComponent(record.id)}`,
        'PUT',
        { name: record.name, data: record.data, summary: projectSummary(record), expectedRevision },
      )
      return project(result.project)
    } catch (error) {
      if (error instanceof ConflictError) {
        // A timed-out response may have committed. A retry can acknowledge that
        // exact next version, but must never replace a different writer's work.
        try {
          const saved = await this.get(record.id)
          if (
            saved &&
            saved.revision === expectedRevision + 1 &&
            saved.name === record.name &&
            JSON.stringify(saved.data) === JSON.stringify(record.data)
          ) {
            return saved
          }
        } catch {
          /* retain the original conflict rather than masking it */
        }
      }
      throw error
    }
  }

  async remove(id: string, expectedRevision: number): Promise<void> {
    await api(`/api/projects/${encodeURIComponent(id)}`, 'DELETE', { expectedRevision })
  }

  async close(): Promise<void> {
    /* no client database to close */
  }
}

/**
 * Opens either the local IndexedDB repository or the authenticated cloud
 * repository depending on `/api/config`. Redirects to `/signin` when a cloud
 * session is missing.
 */
export async function openRepository(): Promise<ProjectRepository> {
  const settings = await platform()
  if (settings.mode === 'local') return new ProjectStore()
  const response = await fetch('/api/session', {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 401) {
    location.replace('/signin')
    throw new Error('Sign in to open your workspace.')
  }
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The account service could not open your session. Retry shortly.')
  }
  const value = await response.json() as { user?: Account; csrf?: string }
  if (!value.user || typeof value.user.id !== 'string' || typeof value.csrf !== 'string' || !value.csrf) {
    throw new Error('The service returned an invalid session.')
  }
  account = value.user
  csrf = value.csrf
  return new CloudProjectStore()
}

/** Signs out of the cloud session and navigates to `/signin`. */
export async function signOut(): Promise<void> {
  await api('/api/auth/logout', 'POST', {})
  account = undefined
  csrf = ''
  location.assign('/signin')
}
