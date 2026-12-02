/**
 * @fileoverview Direct Publishing API for Likha Web (GitHub / GitHub Pages &
 * Cloudflare Pages Direct Upload).
 *
 * Enforces server-side `canPublish` permissions (personal owner/editor or org
 * owner/admin/permitted-editor), validates every static file path and payload
 * size, commits atomically via the GitHub Git Data API or uploads to Cloudflare
 * Pages, and records bounded deployment history (latest 20 per site) in D1.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { Authenticated, Env, HttpError, body, json, now } from './types'
import { rate } from './session'
import { resolveProjectAccess } from './collaboration'
import { readProviderConnection } from './github-auth'
import { isPrivateHost, utf8ByteLength } from '../../editor/vibe/shared/security'

const MAX_PUBLISH_FILES = 60
const MAX_PUBLISH_BYTES = 4 * 1024 * 1024
const MAX_DEPLOYMENTS_PER_SITE = 20
const MAX_MOTION_JS_BYTES = 12 * 1024
const MAX_PLUGIN_RUNTIME_JS_BYTES = 16 * 1024
const MAX_SEARCH_INDEX_BYTES = 256 * 1024

const SAFE_PUBLISH_PATH_RE = /^(?:[a-zA-Z0-9._-]+\/)*[a-zA-Z0-9._-]+$/
const ALLOWED_PUBLISH_FILE_RE = /^(?:_headers|_redirects|CNAME|robots\.txt|assets\/likha-(?:motion|search|store)\.js|assets\/search-index\.json|.+\.(?:html|css|txt|png|jpe?g|webp|gif))$/i
const GH_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/
const BRANCH_RE = /^(?![-/])(?!.*\/\/)(?!.*\.\.)(?!.*\.lock$)[a-zA-Z0-9._/-]{1,80}(?<!\/)$/
const CF_PROJECT_RE = /^[a-z0-9][a-z0-9-]{0,57}$/
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/
const UNSAFE_MOTION_JS_RE = /\b(?:eval|Function|fetch|XMLHttpRequest|WebSocket|sendBeacon|import|document\.cookie|localStorage|sessionStorage)\b/
const UNSAFE_SEARCH_JS_RE = /\b(?:eval|Function|innerHTML|outerHTML|document\.write|document\.cookie|XMLHttpRequest|WebSocket|sendBeacon|import)\b/
const UNSAFE_STORE_JS_RE = /\b(?:eval|Function|innerHTML|outerHTML|document\.write|document\.cookie|fetch|XMLHttpRequest|WebSocket|sendBeacon|import)\b/

export interface PublishFileEntry {
  content: string
  encoding: 'utf-8' | 'base64'
}

/** Validates a static file map before publishing to external hosting providers. */
export function validatePublishFiles(raw: unknown): Record<string, PublishFileEntry> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new HttpError(400, 'Provide a valid map of static site files to publish.')
  }
  const entries = Object.entries(raw as Record<string, unknown>)
  if (!entries.length || entries.length > MAX_PUBLISH_FILES) {
    throw new HttpError(400, `Publish bundle must contain between 1 and ${MAX_PUBLISH_FILES} files.`)
  }
  let totalBytes = 0
  const validated: Record<string, PublishFileEntry> = Object.create(null) as Record<string, PublishFileEntry>
  for (const [rawPath, value] of entries) {
    const filePath = rawPath.trim()
    if (['__proto__', 'constructor', 'prototype'].includes(filePath)) {
      throw new HttpError(400, 'Unsafe publish file key.')
    }
    if (
      !SAFE_PUBLISH_PATH_RE.test(filePath)
      || filePath.includes('..')
      || filePath.startsWith('/')
      || !ALLOWED_PUBLISH_FILE_RE.test(filePath)
    ) {
      throw new HttpError(400, `Unsupported or unsafe publish file path: ${filePath.slice(0, 60)}`)
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new HttpError(400, `Invalid file payload for ${filePath}.`)
    }
    const obj = value as Record<string, unknown>
    if (typeof obj.content !== 'string') {
      throw new HttpError(400, `Missing content for ${filePath}.`)
    }
    const encoding = obj.encoding === 'base64' ? 'base64' : 'utf-8'
    if (encoding === 'base64') {
      const compact = obj.content.replace(/\s+/g, '')
      if (compact.length % 4 !== 0 || !BASE64_RE.test(compact)) {
        throw new HttpError(400, `Invalid base64 payload for ${filePath}.`)
      }
    }
    // Prevent arbitrary attacker-supplied JS from being smuggled through allowlisted runtime paths.
    const lowerPath = filePath.toLowerCase()
    if (lowerPath === 'assets/likha-motion.js') {
      if (encoding !== 'utf-8' || utf8ByteLength(obj.content) > MAX_MOTION_JS_BYTES || UNSAFE_MOTION_JS_RE.test(obj.content)) {
        throw new HttpError(400, 'assets/likha-motion.js failed static safety validation.')
      }
    } else if (lowerPath === 'assets/likha-search.js') {
      if (encoding !== 'utf-8' || utf8ByteLength(obj.content) > MAX_PLUGIN_RUNTIME_JS_BYTES || UNSAFE_SEARCH_JS_RE.test(obj.content)) {
        throw new HttpError(400, 'assets/likha-search.js failed static safety validation.')
      }
    } else if (lowerPath === 'assets/likha-store.js') {
      if (encoding !== 'utf-8' || utf8ByteLength(obj.content) > MAX_PLUGIN_RUNTIME_JS_BYTES || UNSAFE_STORE_JS_RE.test(obj.content)) {
        throw new HttpError(400, 'assets/likha-store.js failed static safety validation.')
      }
    } else if (lowerPath === 'assets/search-index.json') {
      if (encoding !== 'utf-8' || utf8ByteLength(obj.content) > MAX_SEARCH_INDEX_BYTES) {
        throw new HttpError(400, 'assets/search-index.json exceeds the 256 KiB static search limit.')
      }
      try {
        const parsed = JSON.parse(obj.content) as { version?: unknown; documents?: unknown }
        if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.documents)) {
          throw new Error('bad index')
        }
      } catch {
        throw new HttpError(400, 'assets/search-index.json must be a valid Likha search index.')
      }
    }
    totalBytes += utf8ByteLength(obj.content)
    if (totalBytes > MAX_PUBLISH_BYTES) {
      throw new HttpError(413, 'Publish bundle exceeds the 4 MiB direct-publish limit.')
    }
    validated[filePath] = { content: obj.content, encoding }
  }
  if (!validated['index.html']) {
    throw new HttpError(400, 'Publish bundle must include index.html.')
  }
  return validated
}

async function ghFetch(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Likha-Web',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new HttpError(502, 'Could not reach GitHub API (network error or timeout). Please retry.')
  }
}

async function publishToGitHub(
  token: string,
  target: { owner: string; repo: string; branch: string; customDomain: string },
  files: Record<string, PublishFileEntry>,
  commitMessage: string,
): Promise<{ commitSha: string; url: string }> {
  const base = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`
  const refRes = await ghFetch(token, `${base}/git/ref/heads/${encodeURIComponent(target.branch)}`)
  if (!refRes.ok) {
    throw new Error(`Branch "${target.branch}" not found in ${target.owner}/${target.repo} (HTTP ${refRes.status}).`)
  }
  const refData = await refRes.json() as { object?: { sha?: string } }
  const parentCommitSha = refData.object?.sha
  if (!parentCommitSha) throw new Error('GitHub returned an invalid branch reference.')

  const commitRes = await ghFetch(token, `${base}/git/commits/${parentCommitSha}`)
  if (!commitRes.ok) throw new Error('Could not read the latest GitHub commit.')
  const commitData = await commitRes.json() as { tree?: { sha?: string } }
  const baseTreeSha = commitData.tree?.sha

  const treeEntries: Array<{ path: string; mode: string; type: string; sha: string }> = []
  for (const [filePath, entry] of Object.entries(files)) {
    const blobRes = await ghFetch(token, `${base}/git/blobs`, {
      method: 'POST',
      body: JSON.stringify({ content: entry.content, encoding: entry.encoding }),
    })
    if (!blobRes.ok) throw new Error(`Failed uploading ${filePath} to GitHub (HTTP ${blobRes.status}).`)
    const blob = await blobRes.json() as { sha?: string }
    if (!blob.sha) throw new Error(`Missing blob SHA for ${filePath}.`)
    treeEntries.push({ path: filePath, mode: '100644', type: 'blob', sha: blob.sha })
  }

  const treeRes = await ghFetch(token, `${base}/git/trees`, {
    method: 'POST',
    body: JSON.stringify({ ...(baseTreeSha ? { base_tree: baseTreeSha } : {}), tree: treeEntries }),
  })
  if (!treeRes.ok) throw new Error(`Failed creating GitHub tree (HTTP ${treeRes.status}).`)
  const tree = await treeRes.json() as { sha?: string }
  if (!tree.sha) throw new Error('Missing GitHub tree SHA.')

  const newCommitRes = await ghFetch(token, `${base}/git/commits`, {
    method: 'POST',
    body: JSON.stringify({ message: commitMessage, tree: tree.sha, parents: [parentCommitSha] }),
  })
  if (!newCommitRes.ok) throw new Error(`Failed creating GitHub commit (HTTP ${newCommitRes.status}).`)
  const newCommit = await newCommitRes.json() as { sha?: string }
  if (!newCommit.sha) throw new Error('Missing new GitHub commit SHA.')

  const updateRef = await ghFetch(token, `${base}/git/refs/heads/${encodeURIComponent(target.branch)}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: newCommit.sha }),
  })
  if (!updateRef.ok) throw new Error(`Failed updating GitHub branch "${target.branch}" (HTTP ${updateRef.status}).`)

  const isRootPagesRepo = target.repo.toLowerCase() === `${target.owner.toLowerCase()}.github.io`
  const liveUrl = target.customDomain
    ? `https://${target.customDomain}`
    : (isRootPagesRepo ? `https://${target.owner.toLowerCase()}.github.io/` : `https://${target.owner.toLowerCase()}.github.io/${target.repo}/`)
  return { commitSha: newCommit.sha, url: liveUrl }
}

async function publishToCloudflarePages(
  accountId: string,
  token: string,
  target: { project: string; customDomain: string },
  files: Record<string, PublishFileEntry>,
): Promise<{ deploymentId: string; url: string }> {
  const form = new FormData()
  const manifest: Record<string, string> = {}
  for (const [filePath, entry] of Object.entries(files)) {
    const key = `/${filePath}`
    manifest[key] = filePath
    let blob: Blob
    if (entry.encoding === 'base64') {
      try {
        blob = new Blob([Uint8Array.from(atob(entry.content), c => c.charCodeAt(0))])
      } catch {
        throw new Error(`Invalid base64 binary payload for ${filePath}.`)
      }
    } else {
      blob = new Blob([entry.content], { type: 'text/plain;charset=utf-8' })
    }
    form.append(filePath, blob, filePath)
  }
  form.append('manifest', JSON.stringify(manifest))

  let res: Response
  try {
    res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(target.project)}/deployments`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        signal: AbortSignal.timeout(20_000),
      },
    )
  } catch {
    throw new Error('Cloudflare Pages API timed out or could not be reached. Please retry.')
  }
  const payload = await res.json().catch(() => ({})) as {
    success?: boolean
    result?: { id?: string; url?: string }
    errors?: Array<{ message?: string }>
  }
  if (!res.ok || payload.success === false) {
    const reason = payload.errors?.[0]?.message || `Cloudflare Pages returned HTTP ${res.status}.`
    throw new Error(reason)
  }
  const url = target.customDomain
    ? `https://${target.customDomain}`
    : (payload.result?.url || `https://${target.project}.pages.dev`)
  return { deploymentId: payload.result?.id || crypto.randomUUID(), url }
}

/** Handles all `/api/publishing/*` and `/api/projects/:id/{publish-target,publish,deployments}` routes. */
export async function handlePublishingRequest(request: Request, env: Env, auth: Authenticated, path: string): Promise<Response | null> {
  // List user's GitHub personal account + GitHub Organizations + accessible repos
  if (path === '/api/publishing/github/targets' && request.method === 'GET') {
    const conn = await readProviderConnection(env, auth.user.id, 'github')
    if (!conn) throw new HttpError(400, 'Connect your GitHub account for publishing first.')
    const [orgsRes, reposRes] = await Promise.all([
      ghFetch(conn.token, 'https://api.github.com/user/orgs?per_page=30'),
      ghFetch(conn.token, 'https://api.github.com/user/repos?per_page=50&sort=updated&affiliation=owner,organization_member'),
    ])
    if (!reposRes.ok) throw new HttpError(502, 'Could not load repositories from GitHub. Try reconnecting GitHub.')
    const rawOrgs = orgsRes.ok ? await orgsRes.json().catch(() => []) : []
    const rawRepos = await reposRes.json().catch(() => null)
    if (!Array.isArray(rawRepos)) throw new HttpError(502, 'GitHub returned an unexpected repository list format.')
    const orgs = Array.isArray(rawOrgs)
      ? (rawOrgs as Array<{ login?: string }>).filter(o => typeof o?.login === 'string').map(o => o.login!)
      : []
    const repos = (rawRepos as Array<{ full_name?: string; name?: string; owner?: { login?: string }; default_branch?: string; private?: boolean }>)
      .filter(r => typeof r?.full_name === 'string' && typeof r?.name === 'string' && typeof r?.owner?.login === 'string')
      .map(r => ({
        fullName: r.full_name!,
        owner: r.owner!.login!,
        name: r.name!,
        defaultBranch: r.default_branch || 'main',
        private: Boolean(r.private),
      }))
    return json({ account: conn.accountLabel, organizations: orgs, repositories: repos })
  }

  // Create a new GitHub repository under personal account or GitHub Organization
  if (path === '/api/publishing/github/repos' && request.method === 'POST') {
    await rate(env, `gh-repo-create:${auth.user.id}`, 10, 3600)
    const conn = await readProviderConnection(env, auth.user.id, 'github')
    if (!conn) throw new HttpError(400, 'Connect your GitHub account for publishing first.')
    const input = await body(request)
    const repoName = typeof input.name === 'string' ? input.name.trim() : ''
    const orgName = typeof input.org === 'string' ? input.org.trim() : ''
    if (!GH_NAME_RE.test(repoName) || repoName === '.' || repoName === '..') throw new HttpError(400, 'Enter a valid GitHub repository name.')
    if (orgName && (!GH_NAME_RE.test(orgName) || orgName === '.' || orgName === '..')) throw new HttpError(400, 'Invalid GitHub organization name.')
    const endpoint = orgName && orgName.toLowerCase() !== conn.accountLabel.toLowerCase()
      ? `https://api.github.com/orgs/${encodeURIComponent(orgName)}/repos`
      : 'https://api.github.com/user/repos'
    const res = await ghFetch(conn.token, endpoint, {
      method: 'POST',
      body: JSON.stringify({ name: repoName, private: Boolean(input.private), auto_init: true, description: 'Published with Likha Web' }),
    })
    if (!res.ok) throw new HttpError(400, `GitHub could not create repository "${repoName}" (HTTP ${res.status}).`)
    const created = await res.json().catch(() => null) as { full_name?: string; name?: string; owner?: { login?: string }; default_branch?: string } | null
    if (!created?.full_name || !created?.name || !created?.owner?.login) {
      throw new HttpError(502, 'GitHub returned an incomplete repository creation response.')
    }
    return json({
      repository: {
        fullName: created.full_name,
        owner: created.owner.login,
        name: created.name,
        defaultBranch: created.default_branch || 'main',
      },
    }, 201)
  }

  // Read or save per-site publish target
  const targetMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/publish-target$/.exec(path)
  if (targetMatch) {
    const access = await resolveProjectAccess(env, targetMatch[1], auth.user.id)
    if (request.method === 'GET') {
      const row = await env.DB.prepare('SELECT * FROM project_publish_targets WHERE project_id=?')
        .bind(access.project.id)
        .first<{
          provider: 'github' | 'cloudflare'
          target_owner: string
          target_repo: string
          target_branch: string
          target_project: string
          custom_domain: string
          updated_at: number
        }>()
      return json({
        canPublish: access.canPublish,
        target: row ? {
          provider: row.provider,
          owner: row.target_owner,
          repo: row.target_repo,
          branch: row.target_branch,
          project: row.target_project,
          customDomain: row.custom_domain,
          updatedAt: row.updated_at,
        } : null,
      })
    }

    if (request.method === 'PUT') {
      if (!access.canPublish) throw new HttpError(403, 'You do not have permission to configure publishing for this site.')
      const input = await body(request)
      const provider = input.provider === 'github' || input.provider === 'cloudflare' ? input.provider : null
      if (!provider) throw new HttpError(400, 'Choose either github or cloudflare as the publishing provider.')

      const customDomain = typeof input.customDomain === 'string'
        ? input.customDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
        : ''
      if (customDomain && (isPrivateHost(customDomain) || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(customDomain))) {
        throw new HttpError(400, 'Enter a valid public custom domain hostname (e.g. cafe.example.com).')
      }

      let targetOwner = ''
      let targetRepo = ''
      let targetBranch = 'main'
      let targetProject = ''

      if (provider === 'github') {
        targetOwner = typeof input.owner === 'string' ? input.owner.trim() : ''
        targetRepo = typeof input.repo === 'string' ? input.repo.trim() : ''
        targetBranch = typeof input.branch === 'string' && input.branch.trim() ? input.branch.trim() : 'main'
        if (!GH_NAME_RE.test(targetOwner) || !GH_NAME_RE.test(targetRepo) || !BRANCH_RE.test(targetBranch) || targetBranch.includes('..')) {
          throw new HttpError(400, 'Provide a valid GitHub owner, repository name, and branch.')
        }
      } else {
        targetProject = typeof input.project === 'string' ? input.project.trim().toLowerCase() : ''
        if (!CF_PROJECT_RE.test(targetProject)) {
          throw new HttpError(400, 'Provide a valid lowercase Cloudflare Pages project name.')
        }
      }

      const ts = now()
      await env.DB.prepare(
        `INSERT INTO project_publish_targets(project_id,provider,target_owner,target_repo,target_branch,target_project,custom_domain,updated_at)
         VALUES(?,?,?,?,?,?,?,?)
         ON CONFLICT(project_id) DO UPDATE SET
           provider=excluded.provider, target_owner=excluded.target_owner, target_repo=excluded.target_repo,
           target_branch=excluded.target_branch, target_project=excluded.target_project,
           custom_domain=excluded.custom_domain, updated_at=excluded.updated_at`,
      ).bind(access.project.id, provider, targetOwner, targetRepo, targetBranch, targetProject, customDomain, ts).run()

      return json({
        target: { provider, owner: targetOwner, repo: targetRepo, branch: targetBranch, project: targetProject, customDomain, updatedAt: ts },
      })
    }
  }

  // Trigger a direct publish deployment
  const publishMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/publish$/.exec(path)
  if (publishMatch && request.method === 'POST') {
    const access = await resolveProjectAccess(env, publishMatch[1], auth.user.id)
    if (!access.canPublish) throw new HttpError(403, 'You do not have permission to publish this site.')
    await rate(env, `publish:${auth.user.id}`, 20, 3600)

    const target = await env.DB.prepare('SELECT * FROM project_publish_targets WHERE project_id=?')
      .bind(access.project.id)
      .first<{
        provider: 'github' | 'cloudflare'
        target_owner: string
        target_repo: string
        target_branch: string
        target_project: string
        custom_domain: string
      }>()
    if (!target) throw new HttpError(400, 'Configure a GitHub or Cloudflare Pages publish target before publishing.')

    const conn = await readProviderConnection(env, auth.user.id, target.provider)
    if (!conn) {
      throw new HttpError(400, `Connect your ${target.provider === 'github' ? 'GitHub' : 'Cloudflare Pages'} account first.`)
    }

    const input = await body(request, MAX_PUBLISH_BYTES + 32_768)
    const files = validatePublishFiles(input.files)
    const deployId = crypto.randomUUID()
    const startedAt = now()

    let status: 'live' | 'failed' = 'live'
    let url = ''
    let commitSha = ''
    let errorMessage = ''

    try {
      if (target.provider === 'github') {
        const res = await publishToGitHub(
          conn.token,
          { owner: target.target_owner, repo: target.target_repo, branch: target.target_branch, customDomain: target.custom_domain },
          files,
          `Publish ${access.project.name} (rev ${access.project.revision}) via Likha Web`,
        )
        commitSha = res.commitSha
        url = res.url
      } else {
        const res = await publishToCloudflarePages(
          conn.accountId,
          conn.token,
          { project: target.target_project, customDomain: target.custom_domain },
          files,
        )
        commitSha = res.deploymentId
        url = res.url
      }
    } catch (error) {
      status = 'failed'
      errorMessage = (error instanceof Error ? error.message : 'Publishing failed.').slice(0, 300)
    }

    const completedAt = now()
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO project_deployments(id,project_id,provider,status,url,commit_sha,error_message,triggered_by,created_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      ).bind(deployId, access.project.id, target.provider, status, url, commitSha, errorMessage, auth.user.id, startedAt, completedAt),
      env.DB.prepare(
        'DELETE FROM project_deployments WHERE project_id=? AND id NOT IN (SELECT id FROM project_deployments WHERE project_id=? ORDER BY created_at DESC, rowid DESC LIMIT ?)',
      ).bind(access.project.id, access.project.id, MAX_DEPLOYMENTS_PER_SITE),
    ])

    const deployment = { id: deployId, provider: target.provider, status, url, commitSha, errorMessage, createdAt: startedAt, completedAt }
    if (status === 'failed') return json({ deployment, error: errorMessage }, 502)
    return json({ deployment }, 201)
  }

  // Deployment history (latest 20)
  const deploymentsMatch = /^\/api\/projects\/([a-zA-Z0-9_-]{1,100})\/deployments$/.exec(path)
  if (deploymentsMatch && request.method === 'GET') {
    const access = await resolveProjectAccess(env, deploymentsMatch[1], auth.user.id)
    const rows = await env.DB.prepare(
      'SELECT id, provider, status, url, commit_sha, error_message, created_at, completed_at FROM project_deployments WHERE project_id=? ORDER BY created_at DESC LIMIT ?',
    ).bind(access.project.id, MAX_DEPLOYMENTS_PER_SITE).all<{
      id: string
      provider: 'github' | 'cloudflare'
      status: string
      url: string
      commit_sha: string
      error_message: string
      created_at: number
      completed_at: number | null
    }>()
    return json({
      deployments: rows.results.map(d => ({
        id: d.id,
        provider: d.provider,
        status: d.status,
        url: d.url,
        commitSha: d.commit_sha,
        errorMessage: d.error_message,
        createdAt: d.created_at,
        completedAt: d.completed_at,
      })),
    })
  }

  return null
}
