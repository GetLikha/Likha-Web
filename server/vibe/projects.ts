// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { validateCms } from '~/editor/vibe/cms-data'
import { Authenticated, Env, HttpError, body, identifier, json, limit } from './types'
import { rate } from './session'
const MAX_BYTES = 512 * 1024
const HISTORY = 10
interface ProjectRow { id: string; name: string; owner_id: string; revision: number; updated_at: string; overview_heading: string; overview_excerpt: string; page_count: number }
interface VersionRow { project_id: string; revision: number; name: string; updated_at: string }
const forbiddenTags = new Set(['script', 'object', 'embed', 'base', 'meta', 'link', 'style', 'svg', 'math'])
const uriAttributes = new Set(['href', 'src', 'poster', 'action', 'formaction', 'xlink:href', 'background'])
const ALLOWED_SANDBOX_TOKENS = new Set(['allow-scripts', 'allow-same-origin', 'allow-forms', 'allow-popups', 'allow-popups-to-escape-sandbox', 'allow-presentation'])
const PRIVATE_HOST_RE = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[?::1\]?|\[?fe80:.*|\[?fc[0-9a-f]{2}:.*|\[?fd[0-9a-f]{2}:.*)$/i
const PUBLIC_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i
const UNSAFE_CSS_RE = /(?:javascript|vbscript):|expression\s*\(|@import|<\/style|behavior\s*:|-moz-binding\s*:|url\(\s*['"]?\s*(?:javascript|vbscript|data:text\/html)/i
function safeEmbedUrl(raw: string): boolean {
  const value = raw.trim()
  if (!value || value.length > 2048 || /[\s\r\n\0]|&#|&colon;/i.test(value)) return false
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false
    const host = parsed.hostname.toLowerCase()
    return Boolean(host && !PRIVATE_HOST_RE.test(host) && PUBLIC_HOST_RE.test(host))
  } catch { return false }
}
function safeSandbox(raw: string | undefined): boolean {
  if (!raw || !raw.trim()) return false
  return raw.trim().toLowerCase().split(/\s+/).every(t => ALLOWED_SANDBOX_TOKENS.has(t))
}
function safeUrl(value: string): boolean {
  if (/^data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+$/i.test(value)) return true
  if (/&#|&colon;/i.test(value)) return false
  try { return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(value, 'https://local.invalid/').protocol) } catch { return false }
}
function attributes(entries: Iterable<readonly unknown[]>) {
  for (const [name, value] of entries) {
    const lower = String(name).toLowerCase()
    if (/^on/i.test(String(name)) || ['srcdoc', 'srcset', 'ping', 'autofocus'].includes(lower) || (uriAttributes.has(lower) && !safeUrl(String(value)))) throw new HttpError(400, 'Executable or unsafe HTML attributes are not supported.')
  }
}
export async function projectData(value: unknown): Promise<string> {
  if (!value || typeof value !== 'object' || !Array.isArray((value as Record<string, unknown>).pages)) throw new HttpError(400, 'A project must contain pages.')
  const data = value as Record<string, unknown>
  const pages = data.pages as Array<Record<string, unknown>>
  if (!pages.length || pages.length > 100 || pages.some(page => !page || typeof page !== 'object' || Array.isArray(page))) throw new HttpError(400, 'Use between 1 and 100 valid pages.')
  const ids = pages.map(page => page.id).filter(id => id !== undefined)
  if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) throw new HttpError(400, 'Page identifiers must be unique nonempty text.')
  let count = 0
  const markup: string[] = []
  const visit = (node: unknown, depth = 0) => {
    if (++count > 100000 || depth > 70) throw new HttpError(400, 'Project complexity exceeds its safe limit.')
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(item => visit(item, depth + 1)); return }
    for (const [key, item] of Object.entries(node)) {
      const lower = key.toLowerCase()
      if (['__proto__', 'constructor', 'prototype'].includes(lower)) throw new HttpError(400, 'Unsafe project property.')
      if (['script', 'scripts', 'script-export'].includes(lower) && item && (!Array.isArray(item) || item.length)) throw new HttpError(400, 'Executable project content is not supported.')
      if (lower === 'head' && item && JSON.stringify(item) !== '{"type":"head"}' && (!Array.isArray(item) || item.length)) throw new HttpError(400, 'Custom frame headers are not supported.')
      if ((lower === 'tagname' || lower === 'type') && ['script', 'object', 'embed', 'svg', 'math', 'custom-code'].includes(String(item).toLowerCase())) throw new HttpError(400, 'Unsupported executable component.')
      if ((lower === 'tagname' || lower === 'type') && String(item).toLowerCase() === 'iframe') {
        const obj = node as Record<string, unknown>
        const attrs = (obj.attributes && typeof obj.attributes === 'object' ? obj.attributes : {}) as Record<string, unknown>
        const src = String(attrs.src ?? obj.src ?? '')
        const sandbox = typeof attrs.sandbox === 'string' ? attrs.sandbox : undefined
        if ('srcdoc' in attrs || !safeEmbedUrl(src) || !safeSandbox(sandbox)) throw new HttpError(400, 'Only strictly sandboxed HTTPS iframe embeds are allowed.')
      }
      if (lower === 'tagname' && forbiddenTags.has(String(item).toLowerCase())) throw new HttpError(400, 'Unsupported executable element.')
      if (lower === 'attributes' && item && typeof item === 'object') attributes(Object.entries(item))
      if (lower === 'style' && item && typeof item === 'object' && !Array.isArray(item)) {
        for (const val of Object.values(item)) {
          if (typeof val === 'string' && UNSAFE_CSS_RE.test(val)) throw new HttpError(400, 'Unsafe CSS value in project.')
        }
      }
      if (lower === 'src' && typeof item === 'string' && !safeUrl(item)) throw new HttpError(400, 'Unsafe image or media URL.')
      if (['content', 'component', 'components'].includes(lower)) {
        if (typeof item === 'string' && item.includes('<')) markup.push(item)
        if (Array.isArray(item)) item.forEach(child => { if (typeof child === 'string' && child.includes('<')) markup.push(child) })
      }
      visit(item, depth + 1)
    }
  }
  visit(value)
  try { if (data.vibeCms !== undefined) validateCms(data.vibeCms) } catch { throw new HttpError(400, 'CMS data is invalid.') }
  if (typeof data.vibeCustomCss === 'string' && (new TextEncoder().encode(data.vibeCustomCss).length > 32 * 1024 || UNSAFE_CSS_RE.test(data.vibeCustomCss))) {
    throw new HttpError(400, 'Custom CSS is invalid or exceeds the 32 KiB limit.')
  }
  const serialized = JSON.stringify(value)
  if (new TextEncoder().encode(serialized).length > MAX_BYTES) throw new HttpError(413, 'This free-tier cloud edition allows 512 KiB per site. Download a backup and reduce embedded images; larger local projects remain available.')
  for (const html of markup) {
    let unsafe = false
    // Parse HTML with the platform's inert streaming parser. It never executes
    // scripts or fetches referenced assets; browser imports validate again.
    await new HTMLRewriter().on('*', { element(element) {
      try {
        const tag = element.tagName.toLowerCase()
        if (forbiddenTags.has(tag)) unsafe = true
        if (tag === 'iframe') {
          const src = element.getAttribute('src') || ''
          const sandbox = element.getAttribute('sandbox') || undefined
          if (element.hasAttribute('srcdoc') || !safeEmbedUrl(src) || !safeSandbox(sandbox)) unsafe = true
        }
        attributes(element.attributes)
      } catch { unsafe = true }
    } }).transform(new Response(html)).text()
    if (unsafe) throw new HttpError(400, 'Executable or unsupported HTML is not allowed in cloud projects.')
  }
  return serialized
}
async function owned(env: Env, id: string, user: string): Promise<ProjectRow> {
  const project = await env.DB.prepare('SELECT * FROM projects WHERE id=? AND owner_id=?').bind(id, user).first<ProjectRow>()
  if (!project) throw new HttpError(404, 'Site not found in your workspace.')
  return project
}
async function record(env: Env, project: VersionRow | ProjectRow) {
  const id = 'id' in project ? project.id : project.project_id
  const chunks = await env.DB.prepare('SELECT content FROM project_chunks WHERE project_id=? AND revision=? ORDER BY part').bind(id, project.revision).all<{ content: string }>()
  if (!chunks.results.length) throw new HttpError(500, 'This saved version is incomplete. Keep your backup and contact the operator.')
  return { id, name: project.name, revision: project.revision, updatedAt: project.updated_at, data: JSON.parse(chunks.results.map(chunk => chunk.content).join('')) as unknown }
}
export async function projectList(env: Env, auth: Authenticated): Promise<Response> {
  const projects = await env.DB.prepare('SELECT * FROM projects WHERE owner_id=? ORDER BY updated_at DESC LIMIT 5').bind(auth.user.id).all<ProjectRow>()
  const result = projects.results.map(project => ({ id: project.id, name: project.name, revision: project.revision, updatedAt: project.updated_at, summary: { heading: project.overview_heading || project.name, excerpt: project.overview_excerpt, pages: project.page_count } }))
  return json({ projects: result, limits: { sites: limit(env.MAX_SITES_PER_USER, 3, 5), projectBytes: MAX_BYTES, historyVersions: HISTORY } })
}
export async function projectGet(env: Env, auth: Authenticated, id: string, history = false): Promise<Response> {
  const project = await owned(env, identifier(id), auth.user.id)
  if (!history) return json({ project: await record(env, project) })
  const versions = await env.DB.prepare('SELECT * FROM project_versions WHERE project_id=? ORDER BY revision DESC LIMIT ?').bind(id, HISTORY).all<VersionRow>()
  const result = versions.results.map(version => ({ id, name: version.name, revision: version.revision, updatedAt: version.updated_at }))
  return json({ versions: result })
}
export async function projectVersion(env: Env, auth: Authenticated, id: string, revision: number): Promise<Response> {
  await owned(env, identifier(id), auth.user.id)
  if (!Number.isSafeInteger(revision) || revision < 1) throw new HttpError(400, 'Invalid version number.')
  const version = await env.DB.prepare('SELECT * FROM project_versions WHERE project_id=? AND revision=?').bind(id, revision).first<VersionRow>()
  if (!version) throw new HttpError(404, 'This version is no longer retained.')
  return json({ project: await record(env, version) })
}
export async function projectSave(request: Request, env: Env, auth: Authenticated, id: string): Promise<Response> {
  identifier(id)
  await rate(env, `project-save:${auth.user.id}`, 120, 3600)
  await rate(env, 'project-save:global', 500, 86400)
  const input = await body(request, MAX_BYTES + 16384)
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 120 || !Number.isSafeInteger(input.expectedRevision) || Number(input.expectedRevision) < 0) throw new HttpError(400, 'Provide a site name and valid expected revision.')
  const data = await projectData(input.data)
  const name = input.name.trim(); const expected = Number(input.expectedRevision)
  const overview = input.summary && typeof input.summary === 'object' ? input.summary as Record<string, unknown> : {}
  const heading = typeof overview.heading === 'string' ? overview.heading.slice(0, 160) : name
  const excerpt = typeof overview.excerpt === 'string' ? overview.excerpt.slice(0, 200) : ''
  const pages = (input.data as { pages: unknown[] }).pages.length
  const updated = new Date().toISOString(); const operation = crypto.randomUUID()
  const bytes = new TextEncoder().encode(data).length
  const quota = limit(env.MAX_STORAGE_BYTES, 64 * 1024 * 1024, 64 * 1024 * 1024)
  const underQuota = '(SELECT COALESCE(SUM(bytes),0) FROM project_versions)-(SELECT COALESCE(SUM(bytes),0) FROM project_versions WHERE project_id=? AND revision<=?)+?<=?'
  const mutation = expected === 0
    ? env.DB.prepare(`INSERT INTO projects(id,owner_id,name,revision,updated_at,operation_id,overview_heading,overview_excerpt,page_count) SELECT ?,?,?,1,?,?,?,?,? WHERE (SELECT COUNT(*) FROM projects WHERE owner_id=?)<? AND ${underQuota} ON CONFLICT(id) DO NOTHING`)
      .bind(id, auth.user.id, name, updated, operation, heading, excerpt, pages, auth.user.id, limit(env.MAX_SITES_PER_USER, 3, 5), id, expected + 1 - HISTORY, bytes, quota)
    : env.DB.prepare(`UPDATE projects SET name=?,revision=revision+1,updated_at=?,operation_id=?,overview_heading=?,overview_excerpt=?,page_count=? WHERE id=? AND owner_id=? AND revision=? AND ${underQuota}`)
      .bind(name, updated, operation, heading, excerpt, pages, id, auth.user.id, expected, id, expected + 1 - HISTORY, bytes, quota)
  const queries = [mutation,
    env.DB.prepare('INSERT INTO project_versions(project_id,revision,name,updated_at,bytes,operation_id) SELECT id,revision,name,updated_at,?,operation_id FROM projects WHERE id=? AND owner_id=? AND operation_id=?').bind(bytes, id, auth.user.id, operation),
  ]
  for (let offset = 0, part = 0; offset < data.length; part++) {
    let end = Math.min(data.length, offset + 32000)
    if (end < data.length && /[\uD800-\uDBFF]/.test(data[end - 1])) end--
    queries.push(env.DB.prepare('INSERT INTO project_chunks(project_id,revision,part,content) SELECT id,revision,?,? FROM projects WHERE id=? AND owner_id=? AND operation_id=?').bind(part, data.slice(offset, end), id, auth.user.id, operation))
    offset = end
  }
  queries.push(env.DB.prepare('DELETE FROM project_versions WHERE project_id=? AND revision<=? AND EXISTS(SELECT 1 FROM projects WHERE id=? AND owner_id=? AND operation_id=?)').bind(id, expected + 1 - HISTORY, id, auth.user.id, operation))
  const results = await env.DB.batch(queries)
  if (!results[0].meta.changes) throw new HttpError(409, 'The site changed elsewhere or a workspace/storage limit was reached. Export your edits before reopening; nothing was overwritten.')
  // Return the exact accepted revision, rather than a later concurrent writer’s data.
  return json({ project: { id, name, revision: expected + 1, updatedAt: updated, data: input.data } })
}
export async function projectDelete(request: Request, env: Env, auth: Authenticated, id: string): Promise<Response> {
  const input = await body(request)
  if (!Number.isSafeInteger(input.expectedRevision) || Number(input.expectedRevision) < 1) throw new HttpError(400, 'Provide the current revision before deleting a site.')
  const deleted = await env.DB.prepare('DELETE FROM projects WHERE id=? AND owner_id=? AND revision=? RETURNING id').bind(identifier(id), auth.user.id, input.expectedRevision).first()
  if (!deleted) throw new HttpError(409, 'This site changed or is not in your workspace. Refresh before deleting.')
  return json({ deleted: true })
}
