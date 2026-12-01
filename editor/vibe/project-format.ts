// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import DOMPurify from 'dompurify'
import type { ProjectData } from 'grapesjs'
import { validateCms } from './cms-data'
import { safeEmbedSandbox, safeEmbedUrl } from './custom-html'
import { validateCustomCss } from './custom-css'
import { validateCssPlugin } from './css-plugins'
import { convertSilexV3Project, isSilexV3Project } from './silex-v3-import'

export const MAX_PROJECT_BYTES = 8 * 1024 * 1024
export interface ProjectFile {
  format: 'likha-web' | 'silex-vibe'
  version: 1
  name: string
  data: ProjectData
  importedFrom?: 'silex-v3'
  warnings?: string[]
}
const forbiddenTags = ['script', 'object', 'embed', 'base', 'meta', 'link', 'style', 'svg', 'math']
const uriAttributes = new Set(['href', 'src', 'poster', 'action', 'formaction', 'xlink:href', 'background'])
const UNSAFE_STYLE_VAL_RE = /(?:javascript|vbscript):|expression\s*\(|@import|<\/style|behavior\s*:|-moz-binding\s*:|url\(\s*['"]?\s*(?:javascript|vbscript|data:text\/html)/i
export function safeUrl(value: string): boolean {
  if (/^data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+$/i.test(value)) return true
  if (/&#|&colon;/i.test(value)) return false
  try { return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(value, 'https://local.invalid/').protocol) }
  catch { return false }
}
export function safeHtml(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  if (parsed.querySelector(forbiddenTags.join(','))) throw new Error('Executable or unsupported HTML is not allowed in this release.')
  for (const iframe of Array.from(parsed.querySelectorAll('iframe'))) {
    const src = iframe.getAttribute('src') || ''
    const sandbox = iframe.getAttribute('sandbox')
    if (iframe.hasAttribute('srcdoc') || !safeEmbedUrl(src) || !safeEmbedSandbox(sandbox)) {
      throw new Error('Only strictly sandboxed HTTPS iframe embeds are allowed.')
    }
  }
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['iframe'],
    FORBID_TAGS: forbiddenTags,
    FORBID_ATTR: ['srcdoc', 'srcset', 'ping', 'autofocus'],
    ADD_ATTR: ['data-gjs-type', 'sandbox', 'loading', 'referrerpolicy', 'allowfullscreen', 'title', 'target', 'rel'],
  })
  if (DOMPurify.removed.length) throw new Error('This project contains executable or unsupported HTML. Nothing was imported.')
  return clean
}
export function validateProject(data: unknown): asserts data is ProjectData {
  let count = 0
  const visit = (value: unknown, depth: number) => {
    if (++count > 100000 || depth > 70) throw new Error('Project complexity exceeds the safe import limit.')
    if (!value || typeof value !== 'object') return
    if (Array.isArray(value)) { value.forEach(item => visit(item, depth + 1)); return }
    const obj = value as Record<string, unknown>
    for (const [key, item] of Object.entries(obj)) {
      const lower = key.toLowerCase()
      if (['__proto__', 'constructor', 'prototype'].includes(lower)) throw new Error('Unsafe project property.')
      if (['script', 'script-export', 'scripts'].includes(lower) && item && (!Array.isArray(item) || item.length)) throw new Error('Custom scripts and frame headers are not supported in this release.')
      if (lower === 'head' && item && JSON.stringify(item) !== '{"type":"head"}' && (!Array.isArray(item) || item.length)) throw new Error('Custom frame headers are not supported in this release.')
      if (lower === 'tagname' && forbiddenTags.includes(String(item).toLowerCase())) throw new Error('Unsupported executable element.')
      if ((lower === 'tagname' || lower === 'type') && String(item).toLowerCase() === 'iframe') {
        const attrs = (obj.attributes && typeof obj.attributes === 'object' ? obj.attributes : {}) as Record<string, unknown>
        const src = String(attrs.src ?? obj.src ?? '')
        const sandbox = typeof attrs.sandbox === 'string' ? attrs.sandbox : undefined
        if ('srcdoc' in attrs || !safeEmbedUrl(src) || !safeEmbedSandbox(sandbox)) {
          throw new Error('Only strictly sandboxed HTTPS iframe embeds are allowed.')
        }
      }
      if (lower === 'type' && ['script', 'custom-code', 'svg'].includes(String(item).toLowerCase())) throw new Error('Unsupported executable component.')
      if (['content', 'component', 'components'].includes(lower)) {
        if (typeof item === 'string') safeHtml(item)
        if (Array.isArray(item)) item.forEach(child => { if (typeof child === 'string') safeHtml(child) })
      }
      if (lower === 'attributes' && item && typeof item === 'object') {
        for (const [attr, val] of Object.entries(item)) {
          if (/^on/i.test(attr) || ['srcdoc', 'srcset', 'ping', 'autofocus'].includes(attr.toLowerCase())) throw new Error('Unsafe HTML attribute.')
          if (uriAttributes.has(attr.toLowerCase()) && !safeUrl(String(val))) throw new Error('Unsafe URL in project.')
        }
      }
      if (lower === 'style' && item && typeof item === 'object' && !Array.isArray(item)) {
        for (const val of Object.values(item)) {
          if (typeof val === 'string' && UNSAFE_STYLE_VAL_RE.test(val)) throw new Error('Unsafe CSS value in project.')
        }
      }
      if (lower === 'src' && typeof item === 'string' && !safeUrl(item)) throw new Error('Unsafe asset URL.')
      visit(item, depth + 1)
    }
  }
  if (!data || typeof data !== 'object' || !Array.isArray((data as ProjectData).pages) || !(data as ProjectData).pages.length) throw new Error('A project must contain at least one page.')
  if ((data as ProjectData).pages.length > 100) throw new Error('A project can contain at most 100 pages.')
  const pageIds = new Set<string>()
  for (const page of (data as ProjectData).pages) {
    if (!page || typeof page !== 'object' || Array.isArray(page)) throw new Error('Each page must be an object.')
    if (page.id !== undefined) {
      if (typeof page.id !== 'string' || !page.id || pageIds.has(page.id)) throw new Error('Page IDs must be unique nonempty strings.')
      pageIds.add(page.id)
    }
  }
  if ((data as ProjectData).vibeCms !== undefined) validateCms((data as ProjectData).vibeCms)
  const rawCustomCss = (data as Record<string, unknown>).vibeCustomCss
  if (rawCustomCss !== undefined) {
    if (typeof rawCustomCss !== 'string') throw new Error('Invalid custom CSS in project.')
    if (rawCustomCss.trim()) validateCustomCss(rawCustomCss)
  }
  const rawPlugins = (data as Record<string, unknown>).vibeCssPlugins
  if (rawPlugins !== undefined) {
    if (!Array.isArray(rawPlugins)) throw new Error('Invalid CSS plugins list in project.')
    for (const plugin of rawPlugins) {
      if (!plugin || typeof plugin !== 'object' || Array.isArray(plugin)) throw new Error('Invalid CSS plugin entry.')
      const candidate = plugin as Record<string, unknown>
      if (typeof candidate.name !== 'string' || typeof candidate.css !== 'string') throw new Error('Invalid CSS plugin entry.')
      validateCssPlugin(candidate as unknown as Parameters<typeof validateCssPlugin>[0])
    }
  }
  visit(data, 0)
}
export function parseProject(text: string, fallbackName?: string): ProjectFile {
  if (new Blob([text]).size > MAX_PROJECT_BYTES) throw new Error('Project exceeds the 8 MiB import limit.')
  const raw = JSON.parse(text) as unknown
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const file = raw as ProjectFile
    if ((file.format === 'likha-web' || file.format === 'silex-vibe') && file.version === 1) {
      if (typeof file.name !== 'string' || !file.name.trim() || file.name.length > 120) throw new Error('Project name must contain 1–120 characters.')
      validateProject(file.data)
      return file
    }
    if (isSilexV3Project(raw)) {
      const converted = convertSilexV3Project(raw, fallbackName)
      validateProject(converted.data)
      return {
        format: 'likha-web',
        version: 1,
        name: converted.name,
        data: converted.data,
        importedFrom: 'silex-v3',
        warnings: converted.warnings,
      }
    }
  }
  throw new Error('Unsupported project format or version. Use a Likha Web (.likha.json), Silex Vibe (.silex.json), or Silex V3 (website.json) file.')
}
export function serializeProject(name: string, data: ProjectData): string {
  return JSON.stringify({ format: 'likha-web', version: 1, name, data } satisfies ProjectFile, null, 2)
}
export function pageFilename(id: string, index: number, slug?: string, is404?: boolean): string {
  if (index === 0) return 'index.html'
  if (is404) return '404.html'
  const base = (slug?.trim() || id).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80) || `page-${index}`
  return `${base}.html`
}
export interface PageMeta {
  description?: string
  noindex?: boolean
}
function escapeHtmlAttr(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)
}
export function htmlDocument(title: string, html: string, css: string, meta?: PageMeta): string {
  const escaped = escapeHtmlAttr(title)
  const desc = meta?.description?.trim()
  const metaTags = [
    desc ? `<meta name="description" content="${escapeHtmlAttr(desc)}">` : '',
    `<meta property="og:title" content="${escaped}">`,
    desc ? `<meta property="og:description" content="${escapeHtmlAttr(desc)}">` : '',
    meta?.noindex ? '<meta name="robots" content="noindex,nofollow">' : '',
  ].filter(Boolean).join('')
  // Escaping the closing style delimiter prevents CSS from breaking out into HTML.
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaped}</title>${metaTags}<style>${css.replace(/<\/style/gi, '<\\/style')}</style></head>${html}</html>`
}
