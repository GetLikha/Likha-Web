/**
 * @fileoverview Cloud project storage, optimistic-concurrency versioning, D1
 * chunking, and server-side structural/HTML/CSS validation for `/api/projects/*`.
 *
 * Security invariants:
 * - Every query is scoped to `owner_id = auth.user.id` (strict tenant isolation).
 * - Writes enforce `expectedRevision` atomically inside a single `DB.batch()`.
 * - Project JSON, CMS data, custom CSS, CSS plugins, and embedded HTML snippets
 *   are validated server-side before persistence (never trusting client checks).
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { validateCms } from '~/editor/vibe/cms-data'
import { validateSearchConfig } from '~/editor/vibe/shared/search-index'
import { validateStore } from '~/editor/vibe/shared/store-data'
import {
  FORBIDDEN_HTML_TAG_SET,
  MAX_CUSTOM_CSS_BYTES,
  UNSAFE_CSS_RE,
  URI_ATTRIBUTES,
  safeEmbedSandbox,
  safeEmbedUrl,
  safeUrl,
  utf8ByteLength,
  validateCssPluginsPayload,
} from '~/editor/vibe/shared/security'
import { Authenticated, Env, HttpError, body, identifier, json, limit } from './types'
import { rate } from './session'
import { notifyCollabRoom, resolveProjectAccess } from './collaboration'
import type { CollabRole } from './collab-room'
import { resolveOrgMembership } from './organizations'

const MAX_BYTES = 512 * 1024
const HISTORY = 10
const D1_CHUNK_CHARS = 32_000
const DEFAULT_STORAGE_QUOTA_BYTES = 64 * 1024 * 1024

interface ProjectRow {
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

interface VersionRow {
  project_id: string
  revision: number
  name: string
  updated_at: string
}

function validateAttributes(entries: Iterable<readonly unknown[]>): void {
  for (const [name, value] of entries) {
    const lower = String(name).toLowerCase()
    if (
      /^on/i.test(String(name)) ||
      ['srcdoc', 'srcset', 'ping', 'autofocus'].includes(lower) ||
      (URI_ATTRIBUTES.has(lower) && !safeUrl(String(value)))
    ) {
      throw new HttpError(400, 'Executable or unsafe HTML attributes are not supported.')
    }
  }
}

/**
 * Validates an untrusted project JSON payload on the Worker before persisting
 * it to D1. Checks page bounds, node count/depth, prototype pollution keys,
 * sandboxed HTTPS iframe embeds, `vibeCms`, `vibeCustomCss`, `vibeCssPlugins`,
 * and runs Cloudflare's streaming `HTMLRewriter` over all inline markup snippets.
 *
 * @returns The serialized JSON string ready for chunked D1 storage.
 * @throws {HttpError} 400 for unsafe/malformed payloads or 413 if > 512 KiB.
 */
export async function projectData(value: unknown): Promise<string> {
  if (!value || typeof value !== 'object' || !Array.isArray((value as Record<string, unknown>).pages)) {
    throw new HttpError(400, 'A project must contain pages.')
  }
  const data = value as Record<string, unknown>
  const pages = data.pages as Array<Record<string, unknown>>
  if (!pages.length || pages.length > 100 || pages.some(page => !page || typeof page !== 'object' || Array.isArray(page))) {
    throw new HttpError(400, 'Use between 1 and 100 valid pages.')
  }
  const ids = pages.map(page => page.id).filter(id => id !== undefined)
  if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) {
    throw new HttpError(400, 'Page identifiers must be unique nonempty text.')
  }

  let count = 0
  const markup: string[] = []
  const visit = (node: unknown, depth = 0) => {
    if (++count > 100_000 || depth > 70) throw new HttpError(400, 'Project complexity exceeds its safe limit.')
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach(item => visit(item, depth + 1))
      return
    }
    for (const [key, item] of Object.entries(node)) {
      const lower = key.toLowerCase()
      if (['__proto__', 'constructor', 'prototype'].includes(lower)) throw new HttpError(400, 'Unsafe project property.')
      if (['script', 'scripts', 'script-export'].includes(lower) && item && (!Array.isArray(item) || item.length)) {
        throw new HttpError(400, 'Executable project content is not supported.')
      }
      if (lower === 'head' && item && JSON.stringify(item) !== '{"type":"head"}' && (!Array.isArray(item) || item.length)) {
        throw new HttpError(400, 'Custom frame headers are not supported.')
      }
      if ((lower === 'tagname' || lower === 'type') && ['script', 'object', 'embed', 'svg', 'math', 'custom-code'].includes(String(item).toLowerCase())) {
        throw new HttpError(400, 'Unsupported executable component.')
      }
      if ((lower === 'tagname' || lower === 'type') && String(item).toLowerCase() === 'iframe') {
        const obj = node as Record<string, unknown>
        const attrs = (obj.attributes && typeof obj.attributes === 'object' ? obj.attributes : {}) as Record<string, unknown>
        const src = String(attrs.src ?? obj.src ?? '')
        const sandbox = typeof attrs.sandbox === 'string' ? attrs.sandbox : undefined
        if ('srcdoc' in attrs || !safeEmbedUrl(src) || !safeEmbedSandbox(sandbox)) {
          throw new HttpError(400, 'Only strictly sandboxed HTTPS iframe embeds are allowed.')
        }
      }
      if (lower === 'tagname' && FORBIDDEN_HTML_TAG_SET.has(String(item).toLowerCase())) {
        throw new HttpError(400, 'Unsupported executable element.')
      }
      if (lower === 'attributes' && item && typeof item === 'object') validateAttributes(Object.entries(item))
      if (lower === 'style' && item && typeof item === 'object' && !Array.isArray(item)) {
        for (const val of Object.values(item)) {
          if (typeof val === 'string' && UNSAFE_CSS_RE.test(val)) throw new HttpError(400, 'Unsafe CSS value in project.')
        }
      }
      if (lower === 'src' && typeof item === 'string' && !safeUrl(item)) throw new HttpError(400, 'Unsafe image or media URL.')
      if (['content', 'component', 'components'].includes(lower)) {
        if (typeof item === 'string' && item.includes('<')) markup.push(item)
        if (Array.isArray(item)) {
          item.forEach(child => {
            if (typeof child === 'string' && child.includes('<')) markup.push(child)
          })
        }
      }
      visit(item, depth + 1)
    }
  }
  visit(value)

  try {
    if (data.vibeCms !== undefined) validateCms(data.vibeCms)
  } catch {
    throw new HttpError(400, 'CMS data is invalid.')
  }

  try {
    if (data.vibeStore !== undefined) validateStore(data.vibeStore)
  } catch {
    throw new HttpError(400, 'Storefront catalog data is invalid.')
  }

  try {
    if (data.vibeSearch !== undefined) validateSearchConfig(data.vibeSearch)
  } catch {
    throw new HttpError(400, 'Site search configuration is invalid.')
  }

  if (typeof data.vibeCustomCss === 'string' && (utf8ByteLength(data.vibeCustomCss) > MAX_CUSTOM_CSS_BYTES || UNSAFE_CSS_RE.test(data.vibeCustomCss))) {
    throw new HttpError(400, 'Custom CSS is invalid or exceeds the 32 KiB limit.')
  }

  if (data.vibeCssPlugins !== undefined) {
    try {
      const pluginBlocks = validateCssPluginsPayload(data.vibeCssPlugins)
      markup.push(...pluginBlocks)
    } catch {
      throw new HttpError(400, 'CSS plugins are invalid or exceed safety limits.')
    }
  }

  const serialized = JSON.stringify(value)
  if (utf8ByteLength(serialized) > MAX_BYTES) {
    throw new HttpError(413, 'This free-tier cloud edition allows 512 KiB per site. Download a backup and reduce embedded images; larger local projects remain available.')
  }

  for (const html of markup) {
    let unsafe = false
    // Parse HTML with the platform's inert streaming parser. It never executes
    // scripts or fetches referenced assets; browser imports validate again.
    await new HTMLRewriter().on('*', {
      element(element) {
        try {
          const tag = element.tagName.toLowerCase()
          if (FORBIDDEN_HTML_TAG_SET.has(tag)) unsafe = true
          if (tag === 'iframe') {
            const src = element.getAttribute('src') || ''
            const sandbox = element.getAttribute('sandbox') || undefined
            if (element.hasAttribute('srcdoc') || !safeEmbedUrl(src) || !safeEmbedSandbox(sandbox)) unsafe = true
          }
          validateAttributes(element.attributes)
        } catch {
          unsafe = true
        }
      },
    }).transform(new Response(html)).text()
    if (unsafe) throw new HttpError(400, 'Executable or unsupported HTML is not allowed in cloud projects.')
  }

  return serialized
}

async function record(env: Env, project: VersionRow | ProjectRow, role?: CollabRole) {
  const id = 'id' in project ? project.id : project.project_id
  const chunks = await env.DB.prepare(
    'SELECT content FROM project_chunks WHERE project_id=? AND revision=? ORDER BY part',
  ).bind(id, project.revision).all<{ content: string }>()
  if (!chunks.results.length) {
    throw new HttpError(500, 'This saved version is incomplete. Keep your backup and contact the operator.')
  }
  return {
    id,
    name: project.name,
    revision: project.revision,
    updatedAt: project.updated_at,
    ...(role ? { role } : {}),
    data: JSON.parse(chunks.results.map(chunk => chunk.content).join('')) as unknown,
  }
}

/** Lists personal or organization-scoped sites accessible to the authenticated user, newest first. */
export async function projectList(env: Env, auth: Authenticated, orgId?: string | null): Promise<Response> {
  let rows: Array<ProjectRow & { access_role: CollabRole }>
  if (orgId) {
    const membership = await resolveOrgMembership(env, orgId, auth.user.id)
    if (!membership) throw new HttpError(404, 'Organization not found.')
    const mappedRole: CollabRole = membership.role === 'owner' || membership.role === 'admin' ? 'owner' : membership.role
    const projects = await env.DB.prepare(
      'SELECT * FROM projects WHERE org_id=? ORDER BY updated_at DESC LIMIT 25',
    ).bind(membership.orgId).all<ProjectRow>()
    rows = projects.results.map(p => ({ ...p, access_role: mappedRole }))
  } else {
    const projects = await env.DB.prepare(
      `SELECT p.*, 'owner' AS access_role FROM projects p WHERE p.owner_id=? AND p.org_id IS NULL
       UNION ALL
       SELECT p.*, m.role AS access_role FROM projects p JOIN project_members m ON m.project_id=p.id WHERE m.user_id=? AND p.org_id IS NULL
       ORDER BY updated_at DESC LIMIT 25`,
    ).bind(auth.user.id, auth.user.id).all<ProjectRow & { access_role: CollabRole }>()
    rows = projects.results
  }
  const result = rows.map(project => ({
    id: project.id,
    name: project.name,
    orgId: project.org_id ?? null,
    revision: project.revision,
    updatedAt: project.updated_at,
    role: project.access_role,
    summary: {
      heading: project.overview_heading || project.name,
      excerpt: project.overview_excerpt,
      pages: project.page_count,
    },
  }))
  return json({
    projects: result,
    limits: {
      sites: limit(env.MAX_SITES_PER_USER, 3, 5),
      projectBytes: MAX_BYTES,
      historyVersions: HISTORY,
    },
  })
}

/** Fetches the latest revision (or version history metadata) of an accessible site. */
export async function projectGet(env: Env, auth: Authenticated, id: string, history = false): Promise<Response> {
  const access = await resolveProjectAccess(env, id, auth.user.id)
  if (!history) return json({ project: await record(env, access.project, access.role) })
  const versions = await env.DB.prepare(
    'SELECT * FROM project_versions WHERE project_id=? ORDER BY revision DESC LIMIT ?',
  ).bind(access.project.id, HISTORY).all<VersionRow>()
  const result = versions.results.map(version => ({
    id: access.project.id,
    name: version.name,
    revision: version.revision,
    updatedAt: version.updated_at,
  }))
  return json({ versions: result, role: access.role })
}

/** Fetches a specific historical revision of an accessible site. */
export async function projectVersion(env: Env, auth: Authenticated, id: string, revision: number): Promise<Response> {
  const access = await resolveProjectAccess(env, id, auth.user.id)
  if (!Number.isSafeInteger(revision) || revision < 1) throw new HttpError(400, 'Invalid version number.')
  const version = await env.DB.prepare(
    'SELECT * FROM project_versions WHERE project_id=? AND revision=?',
  ).bind(access.project.id, revision).first<VersionRow>()
  if (!version) throw new HttpError(404, 'This version is no longer retained.')
  return json({ project: await record(env, version, access.role) })
}

/**
 * Atomically creates (`expectedRevision === 0`) or updates an owned site in D1,
 * chunking the JSON payload at UTF-16-safe boundaries (`<= 32,000` chars per row)
 * and pruning revisions older than the 10-version retention window.
 */
export async function projectSave(request: Request, env: Env, auth: Authenticated, id: string): Promise<Response> {
  identifier(id)
  await rate(env, `project-save:${auth.user.id}`, 120, 3600)
  await rate(env, 'project-save:global', 500, 86400)
  const input = await body(request, MAX_BYTES + 16_384)
  if (
    typeof input.name !== 'string' || !input.name.trim() || input.name.length > 120 ||
    !Number.isSafeInteger(input.expectedRevision) || Number(input.expectedRevision) < 0
  ) {
    throw new HttpError(400, 'Provide a site name and valid expected revision.')
  }
  const data = await projectData(input.data)
  const name = input.name.trim()
  const expected = Number(input.expectedRevision)
  let ownerId = auth.user.id
  let role: CollabRole = 'owner'
  let targetOrgId: string | null = null
  if (expected === 0 && typeof input.orgId === 'string' && input.orgId.trim()) {
    const membership = await resolveOrgMembership(env, input.orgId.trim(), auth.user.id)
    if (!membership) throw new HttpError(404, 'Organization not found.')
    if (membership.role === 'viewer') throw new HttpError(403, 'Viewers cannot create sites in this organization.')
    targetOrgId = membership.orgId
    role = membership.role === 'owner' || membership.role === 'admin' ? 'owner' : 'editor'
  } else if (expected > 0) {
    const access = await resolveProjectAccess(env, id, auth.user.id)
    if (access.role === 'viewer') {
      throw new HttpError(403, 'Viewers cannot modify this site. Ask the site owner for Editor access.')
    }
    ownerId = access.project.owner_id
    targetOrgId = access.project.org_id
    role = access.role
  }
  const overview = input.summary && typeof input.summary === 'object' ? input.summary as Record<string, unknown> : {}
  const heading = typeof overview.heading === 'string' ? overview.heading.slice(0, 160) : name
  const excerpt = typeof overview.excerpt === 'string' ? overview.excerpt.slice(0, 200) : ''
  const pages = (input.data as { pages: unknown[] }).pages.length
  const updated = new Date().toISOString()
  const operation = crypto.randomUUID()
  const bytes = utf8ByteLength(data)
  const quota = limit(env.MAX_STORAGE_BYTES, DEFAULT_STORAGE_QUOTA_BYTES, DEFAULT_STORAGE_QUOTA_BYTES)
  // Compute net storage after pruning versions older than the 10-version window so saves near quota succeed cleanly.
  const underQuota = '(SELECT COALESCE(SUM(bytes),0) FROM project_versions)-(SELECT COALESCE(SUM(bytes),0) FROM project_versions WHERE project_id=? AND revision<=?)+?<=?'
  const mutation = expected === 0
    ? (targetOrgId
      ? env.DB.prepare(
        `INSERT INTO projects(id,owner_id,org_id,name,revision,updated_at,operation_id,overview_heading,overview_excerpt,page_count) SELECT ?,?,?,?,1,?,?,?,?,? WHERE (SELECT COUNT(*) FROM projects WHERE org_id=?)<? AND ${underQuota} ON CONFLICT(id) DO NOTHING`,
      ).bind(
        id, ownerId, targetOrgId, name, updated, operation, heading, excerpt, pages,
        targetOrgId, 10, id, expected + 1 - HISTORY, bytes, quota,
      )
      : env.DB.prepare(
        `INSERT INTO projects(id,owner_id,org_id,name,revision,updated_at,operation_id,overview_heading,overview_excerpt,page_count) SELECT ?,?,?,?,1,?,?,?,?,? WHERE (SELECT COUNT(*) FROM projects WHERE owner_id=? AND org_id IS NULL)<? AND ${underQuota} ON CONFLICT(id) DO NOTHING`,
      ).bind(
        id, ownerId, targetOrgId, name, updated, operation, heading, excerpt, pages,
        ownerId, limit(env.MAX_SITES_PER_USER, 3, 5), id, expected + 1 - HISTORY, bytes, quota,
      ))
    : env.DB.prepare(
      `UPDATE projects SET name=?,revision=revision+1,updated_at=?,operation_id=?,overview_heading=?,overview_excerpt=?,page_count=? WHERE id=? AND owner_id=? AND revision=? AND ${underQuota}`,
    ).bind(
      name, updated, operation, heading, excerpt, pages,
      id, ownerId, expected, id, expected + 1 - HISTORY, bytes, quota,
    )

  const queries = [
    mutation,
    env.DB.prepare(
      'INSERT INTO project_versions(project_id,revision,name,updated_at,bytes,operation_id) SELECT id,revision,name,updated_at,?,operation_id FROM projects WHERE id=? AND owner_id=? AND operation_id=?',
    ).bind(bytes, id, ownerId, operation),
  ]
  for (let offset = 0, part = 0; offset < data.length; part++) {
    let end = Math.min(data.length, offset + D1_CHUNK_CHARS)
    // Never split a UTF-16 surrogate pair across adjacent D1 chunks.
    if (end < data.length && /[\uD800-\uDBFF]/.test(data[end - 1])) end--
    queries.push(
      env.DB.prepare(
        'INSERT INTO project_chunks(project_id,revision,part,content) SELECT id,revision,?,? FROM projects WHERE id=? AND owner_id=? AND operation_id=?',
      ).bind(part, data.slice(offset, end), id, ownerId, operation),
    )
    offset = end
  }
  queries.push(
    env.DB.prepare(
      'DELETE FROM project_versions WHERE project_id=? AND revision<=? AND EXISTS(SELECT 1 FROM projects WHERE id=? AND owner_id=? AND operation_id=?)',
    ).bind(id, expected + 1 - HISTORY, id, ownerId, operation),
  )

  const results = await env.DB.batch(queries)
  if (!results[0].meta.changes) {
    throw new HttpError(409, 'The site changed elsewhere or a workspace/storage limit was reached. Export your edits before reopening; nothing was overwritten.')
  }
  await notifyCollabRoom(env, id, '/internal/revision', {
    revision: expected + 1,
    updatedBy: auth.user.name,
    updatedById: auth.user.id,
    updatedAt: updated,
  })
  // Return the exact accepted revision rather than re-reading a later concurrent writer's data.
  return json({ project: { id, name, revision: expected + 1, updatedAt: updated, role, data: input.data } })
}

/** Deletes a site when the caller has delete permission and `expectedRevision` matches. */
export async function projectDelete(request: Request, env: Env, auth: Authenticated, id: string): Promise<Response> {
  const input = await body(request)
  if (!Number.isSafeInteger(input.expectedRevision) || Number(input.expectedRevision) < 1) {
    throw new HttpError(400, 'Provide the current revision before deleting a site.')
  }
  const access = await resolveProjectAccess(env, id, auth.user.id)
  if (!access.canDelete) {
    throw new HttpError(403, 'You do not have permission to delete this site.')
  }
  const deleted = await env.DB.prepare(
    'DELETE FROM projects WHERE id=? AND revision=? RETURNING id',
  ).bind(access.project.id, input.expectedRevision).first()
  if (!deleted) throw new HttpError(409, 'This site changed. Refresh before deleting.')
  return json({ deleted: true })
}
