/**
 * @fileoverview Live GitHub Releases / Tags version checker, SemVer comparator,
 * and community plugin registry search helpers for `/plugins`.
 *
 * Uses polite 15-minute `localStorage` caching so unauthenticated browsers stay
 * well within GitHub's 60 req/hr rate limit and degrade cleanly when offline.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { LikhaPluginCategory, LikhaPluginManifest } from './plugin-host'

export interface GitHubReleaseEntry {
  version: string
  tagName: string
  title: string
  notes: string
  publishedAt: string
  htmlUrl: string
}

export interface PluginReleaseStatus {
  githubRepo: string
  latestVersion: string
  releases: GitHubReleaseEntry[]
  fetchedAt: number
  source: 'github' | 'cache' | 'fallback'
}

export interface CommunityRegistryEntry {
  id: string
  name: string
  version: string
  category: LikhaPluginCategory
  githubRepo: string
  repoUrl: string
  author: string
  summary: string
  capabilities: string[]
  official?: boolean
}

export const RELEASE_CACHE_KEY = 'likha-plugin-release-cache-v1'
export const RELEASE_CACHE_TTL_MS = 15 * 60 * 1000
/** Reserved endpoint for the upcoming community plugin index repository. */
export const COMMUNITY_REGISTRY_URL = 'https://raw.githubusercontent.com/GetLikha/likha-plugin-registry/main/index.json'

/** Normalizes a tag like `v0.1.2` -> `0.1.2`. */
export function normalizeSemver(raw: string): string {
  return String(raw || '').trim().replace(/^v/i, '')
}

/**
 * Compares two SemVer strings (`a` vs `b`).
 * Returns `1` if `a > b`, `-1` if `a < b`, or `0` if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = normalizeSemver(a).split(/[-+]/)[0].split('.').map(n => parseInt(n, 10) || 0)
  const pb = normalizeSemver(b).split(/[-+]/)[0].split('.').map(n => parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length, 3)
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0
    const db = pb[i] ?? 0
    if (da > db) return 1
    if (da < db) return -1
  }
  return 0
}

/** Returns true when `latestVersion` is strictly newer than `installedVersion`. */
export function hasNewerRelease(installedVersion: string, latestVersion: string): boolean {
  return compareSemver(latestVersion, installedVersion) > 0
}

function readCache(storage?: Pick<Storage, 'getItem'>): Record<string, PluginReleaseStatus> {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    const raw = store?.getItem(RELEASE_CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, PluginReleaseStatus>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeCache(cache: Record<string, PluginReleaseStatus>, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    store?.setItem(RELEASE_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // Ignore private-mode storage errors.
  }
}

/**
 * Fetches live release history from GitHub (`releases`, falling back to `tags`
 * if no formal Release exists) for a plugin repository.
 */
export async function fetchGitHubPluginReleases(
  githubRepo: string,
  fallbackVersion: string,
  options?: { forceRefresh?: boolean; fetchImpl?: typeof fetch; storage?: Pick<Storage, 'getItem' | 'setItem'> },
): Promise<PluginReleaseStatus> {
  const cache = readCache(options?.storage)
  const cached = cache[githubRepo]
  if (!options?.forceRefresh && cached && Date.now() - cached.fetchedAt < RELEASE_CACHE_TTL_MS) {
    return { ...cached, source: 'cache' }
  }

  const fetcher = options?.fetchImpl ?? (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined)
  if (!fetcher) {
    return {
      githubRepo,
      latestVersion: normalizeSemver(fallbackVersion),
      releases: [{
        version: normalizeSemver(fallbackVersion),
        tagName: `v${normalizeSemver(fallbackVersion)}`,
        title: `v${normalizeSemver(fallbackVersion)}`,
        notes: 'Offline fallback metadata.',
        publishedAt: '',
        htmlUrl: `https://github.com/${githubRepo}/releases`,
      }],
      fetchedAt: Date.now(),
      source: 'fallback',
    }
  }

  const headers = { Accept: 'application/vnd.github+json' }
  try {
    const relRes = await fetcher(`https://api.github.com/repos/${githubRepo}/releases?per_page=10`, { headers })
    let releases: GitHubReleaseEntry[] = []
    if (relRes.ok) {
      const json = (await relRes.json()) as Array<{
        tag_name?: string; name?: string; body?: string; published_at?: string; html_url?: string; draft?: boolean
      }>
      if (Array.isArray(json)) {
        releases = json
          .filter(r => !r.draft && typeof r.tag_name === 'string' && r.tag_name.trim())
          .map(r => ({
            version: normalizeSemver(r.tag_name!),
            tagName: r.tag_name!.trim(),
            title: (r.name || r.tag_name!).trim(),
            notes: (r.body || 'No release notes provided.').trim().slice(0, 2000),
            publishedAt: r.published_at || '',
            htmlUrl: r.html_url || `https://github.com/${githubRepo}/releases`,
          }))
      }
    }

    // Fallback to git tags if a repository has tagged releases without a formal GitHub Release object.
    if (!releases.length) {
      const tagRes = await fetcher(`https://api.github.com/repos/${githubRepo}/tags?per_page=10`, { headers })
      if (tagRes.ok) {
        const tags = (await tagRes.json()) as Array<{ name?: string }>
        if (Array.isArray(tags)) {
          releases = tags
            .filter(t => typeof t.name === 'string' && /^v?\d+\.\d+/i.test(t.name))
            .map(t => ({
              version: normalizeSemver(t.name!),
              tagName: t.name!.trim(),
              title: t.name!.trim(),
              notes: 'Tagged release on GitHub.',
              publishedAt: '',
              htmlUrl: `https://github.com/${githubRepo}/releases/tag/${encodeURIComponent(t.name!.trim())}`,
            }))
        }
      }
    }

    if (releases.length) {
      releases.sort((a, b) => compareSemver(b.version, a.version))
      const status: PluginReleaseStatus = {
        githubRepo,
        latestVersion: releases[0].version,
        releases,
        fetchedAt: Date.now(),
        source: 'github',
      }
      cache[githubRepo] = status
      writeCache(cache, options?.storage)
      return status
    }
  } catch {
    // Network or GitHub rate-limit failure; fall through cleanly to cached or fallback version.
  }

  if (cached) return { ...cached, source: 'cache' }
  return {
    githubRepo,
    latestVersion: normalizeSemver(fallbackVersion),
    releases: [{
      version: normalizeSemver(fallbackVersion),
      tagName: `v${normalizeSemver(fallbackVersion)}`,
      title: `v${normalizeSemver(fallbackVersion)}`,
      notes: 'Unable to reach GitHub right now. Showing catalog version.',
      publishedAt: '',
      htmlUrl: `https://github.com/${githubRepo}/releases`,
    }],
    fetchedAt: Date.now(),
    source: 'fallback',
  }
}

/** Filters official and future community plugin manifests by search query & category. */
export function filterPluginCatalog(
  catalog: readonly (LikhaPluginManifest | CommunityRegistryEntry)[],
  query: string,
  filter: 'all' | 'installed' | LikhaPluginCategory,
  installedIds: Set<string>,
): Array<LikhaPluginManifest | CommunityRegistryEntry> {
  const q = query.trim().toLowerCase()
  return catalog.filter(entry => {
    if (filter === 'installed' && !installedIds.has(entry.id)) return false
    if (filter !== 'all' && filter !== 'installed' && entry.category !== filter) return false
    if (!q) return true
    const haystack = `${entry.name} ${entry.summary} ${entry.author} ${entry.category} ${entry.capabilities.join(' ')} ${entry.githubRepo}`.toLowerCase()
    return haystack.includes(q)
  })
}
