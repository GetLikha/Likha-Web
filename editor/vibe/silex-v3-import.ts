/**
 * @fileoverview Experimental Silex V3 (`website.json`) project detector and
 * converter, translating legacy Silex structures into validated Likha Web
 * projects with transparent compatibility warnings.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { ProjectData } from 'grapesjs'
import { DEFAULT_EMBED_SANDBOX, safeEmbedSandbox, safeEmbedUrl, sanitizeCustomHtml } from './custom-html'

const FORBIDDEN_TAGS = new Set(['script', 'object', 'embed', 'base', 'meta', 'link', 'style', 'svg', 'math'])
const FORBIDDEN_TYPES = new Set(['script', 'custom-code', 'svg'])
const URI_ATTRS = new Set(['href', 'src', 'poster', 'action', 'formaction', 'xlink:href', 'background'])
const UNSAFE_CSS_RE = /(?:javascript|vbscript):|expression\s*\(|@import|<\/style|behavior\s*:|-moz-binding\s*:|url\(\s*['"]?\s*(?:javascript|vbscript|data:text\/html)/i

export interface SilexV3ImportResult {
  name: string
  data: ProjectData
  warnings: string[]
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function safeImportUrl(value: string): boolean {
  if (/^data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+$/i.test(value)) return true
  if (/&#|&colon;/i.test(value)) return false
  try {
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(value, 'https://local.invalid/').protocol)
  } catch {
    return false
  }
}

function isSilexServerAsset(value: string): boolean {
  return /^\/?api\/website\/assets\//i.test(value.trim())
}

/**
 * Detects an upstream Silex V3 project JSON (website.json / .html.json)
 * vs. a native Likha Web / Silex Vibe project envelope.
 */
export function isSilexV3Project(raw: unknown): raw is Record<string, unknown> {
  if (!isPlainObject(raw)) return false
  if (raw.format === 'likha-web' || raw.format === 'silex-vibe') return false
  if (!Array.isArray(raw.pages) || raw.pages.length === 0) return false
  const hasSilexSignals =
    'styles' in raw
    || 'assets' in raw
    || 'settings' in raw
    || 'symbols' in raw
    || 'pagesFolder' in raw
    || 'publication' in raw
    || raw.pages.some(p => isPlainObject(p) && ('frames' in p || 'component' in p || 'isFile' in p))
  return hasSilexSignals
}

function sanitizeSlug(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.html?$/i, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  if (!cleaned || cleaned === 'index' || cleaned === '404') return ''
  return cleaned
}

/**
 * Converts an upstream Silex V3 project file (website.json / .html.json) into a
 * sanitized Likha Web ProjectData payload, returning clear warnings for any
 * unsupported or stripped Silex V3 features.
 */
export function convertSilexV3Project(raw: Record<string, unknown>, fallbackName?: string): SilexV3ImportResult {
  const warnings: string[] = []
  let removedNodes = 0
  let removedAttrs = 0
  let removedCssProps = 0
  let serverAssetRefs = 0
  let visited = 0

  const rawPages = Array.isArray(raw.pages) ? raw.pages : []
  if (!rawPages.length) throw new Error('Silex V3 project contains no pages.')
  if (rawPages.length > 100) throw new Error('Silex V3 project exceeds the 100-page limit.')

  const splitPages = rawPages.filter(p => isPlainObject(p) && p.isFile === true && !('frames' in p) && !('component' in p))
  if (splitPages.length === rawPages.length) {
    throw new Error('This Silex V3 website.json uses split page files (pages/*.json). Export a single-file project with embedded pages before importing.')
  }
  if (splitPages.length > 0) {
    warnings.push(`Skipped ${splitPages.length} split-file page reference(s) that require external pages/*.json files.`)
  }

  const settings = isPlainObject(raw.settings) ? raw.settings : {}
  if (typeof settings.head === 'string' && settings.head.trim()) {
    warnings.push('Stripped custom <head> HTML/scripts from Silex V3 site settings.')
  }
  if (raw.dataSources && ((Array.isArray(raw.dataSources) && raw.dataSources.length) || (isPlainObject(raw.dataSources) && Object.keys(raw.dataSources).length))) {
    warnings.push('Silex V3 external CMS dataSources are not supported in local import and were omitted.')
  }

  const sanitizeStyleObject = (obj: Record<string, unknown>): Record<string, unknown> => {
    const clean: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
      if (['__proto__', 'constructor', 'prototype'].includes(k.toLowerCase())) continue
      if (typeof v === 'string' && UNSAFE_CSS_RE.test(v)) {
        removedCssProps++
        continue
      }
      clean[k] = v
    }
    return clean
  }

  const sanitizeComponentNode = (node: unknown, depth: number): unknown => {
    if (++visited > 100000 || depth > 70) {
      throw new Error('Silex V3 project complexity exceeds the safe import limit.')
    }
    if (typeof node === 'string') return node
    if (!isPlainObject(node)) return undefined

    const tagName = typeof node.tagName === 'string' ? node.tagName.toLowerCase() : ''
    const type = typeof node.type === 'string' ? node.type.toLowerCase() : ''

    if (FORBIDDEN_TAGS.has(tagName) || FORBIDDEN_TYPES.has(type)) {
      removedNodes++
      return undefined
    }

    const isIframe = tagName === 'iframe' || type === 'iframe'
    const rawAttrs = isPlainObject(node.attributes) ? node.attributes : {}
    if (isIframe) {
      const src = String(rawAttrs.src ?? node.src ?? '').trim()
      if (!safeEmbedUrl(src)) {
        removedNodes++
        return undefined
      }
    }

    const clean: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(node)) {
      const lower = key.toLowerCase()
      if (['__proto__', 'constructor', 'prototype'].includes(lower)) continue
      if (['script', 'scripts', 'script-export', 'head'].includes(lower)) {
        if (val && (!Array.isArray(val) || val.length)) removedNodes++
        continue
      }
      if (lower === 'attributes' && isPlainObject(val)) {
        const cleanAttrs: Record<string, unknown> = {}
        for (const [attr, attrVal] of Object.entries(val)) {
          const attrLower = attr.toLowerCase()
          if (['__proto__', 'constructor', 'prototype'].includes(attrLower)) continue
          if (/^on/i.test(attr) || ['srcdoc', 'srcset', 'ping', 'autofocus'].includes(attrLower)) {
            removedAttrs++
            continue
          }
          if (URI_ATTRS.has(attrLower)) {
            const strVal = String(attrVal ?? '')
            if (isSilexServerAsset(strVal)) {
              serverAssetRefs++
              continue
            }
            if (isIframe && attrLower === 'src') {
              if (!safeEmbedUrl(strVal)) { removedAttrs++; continue }
            } else if (!safeImportUrl(strVal)) {
              removedAttrs++
              continue
            }
          }
          if (isIframe && attrLower === 'sandbox') {
            cleanAttrs[attr] = safeEmbedSandbox(String(attrVal ?? '')) ? String(attrVal) : DEFAULT_EMBED_SANDBOX
            continue
          }
          cleanAttrs[attr] = attrVal
        }
        if (isIframe && !cleanAttrs.sandbox) {
          cleanAttrs.sandbox = DEFAULT_EMBED_SANDBOX
        }
        clean.attributes = cleanAttrs
        continue
      }
      if (lower === 'style' && isPlainObject(val)) {
        clean.style = sanitizeStyleObject(val)
        continue
      }
      if (lower === 'src' && typeof val === 'string') {
        if (isSilexServerAsset(val)) { serverAssetRefs++; continue }
        if (isIframe ? !safeEmbedUrl(val) : !safeImportUrl(val)) { removedAttrs++; continue }
        clean.src = val
        continue
      }
      if (lower === 'components' && Array.isArray(val)) {
        clean.components = val
          .map(child => sanitizeComponentNode(child, depth + 1))
          .filter(child => child !== undefined)
        continue
      }
      if (lower === 'component' && isPlainObject(val)) {
        clean.component = sanitizeComponentNode(val, depth + 1)
        continue
      }
      if (lower === 'frames' && Array.isArray(val)) {
        clean.frames = val
          .filter(isPlainObject)
          .map(frame => {
            const f: Record<string, unknown> = {}
            for (const [fk, fv] of Object.entries(frame)) {
              if (['__proto__', 'constructor', 'prototype'].includes(fk.toLowerCase())) continue
              if (fk === 'component') f.component = sanitizeComponentNode(fv, depth + 1)
              else if (fk !== 'head') f[fk] = fv
            }
            return f
          })
        continue
      }
      clean[key] = val
    }

    if (isIframe && !isPlainObject(clean.attributes)) {
      clean.attributes = { sandbox: DEFAULT_EMBED_SANDBOX }
    }
    return clean
  }

  const usedIds = new Set<string>()
  const convertedPages: Record<string, unknown>[] = []

  rawPages.forEach((entry, index) => {
    if (!isPlainObject(entry)) return
    if (entry.isFile === true && !('frames' in entry) && !('component' in entry)) return

    let id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 80) : `page-${index + 1}`
    while (usedIds.has(id)) id = `${id}-${convertedPages.length + 1}`
    usedIds.add(id)

    const pageName = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim().slice(0, 120) : `Page ${convertedPages.length + 1}`
    const page: Record<string, unknown> = { id, name: pageName }

    if (convertedPages.length === 0) {
      if (typeof settings.title === 'string' && settings.title.trim()) page.seoTitle = settings.title.trim().slice(0, 120)
      if (typeof settings.description === 'string' && settings.description.trim()) page.seoDescription = settings.description.trim().slice(0, 320)
    }

    const rawPermalink = entry.permalink ?? entry.slug
    if (typeof rawPermalink === 'string' && /404/.test(rawPermalink) && convertedPages.length > 0) {
      page.is404 = true
    } else if (convertedPages.length > 0) {
      const slug = sanitizeSlug(rawPermalink)
      if (slug) page.slug = slug
    }

    if (Array.isArray(entry.frames)) {
      page.frames = entry.frames
        .filter(isPlainObject)
        .map(frame => {
          const f: Record<string, unknown> = {}
          if (frame.id) f.id = frame.id
          if (frame.component) f.component = sanitizeComponentNode(frame.component, 1)
          return f
        })
    } else if (typeof entry.component === 'string') {
      try {
        const sanitized = sanitizeCustomHtml(entry.component)
        page.component = sanitized.html
        if (sanitized.strippedUnsafe) removedNodes++
      } catch {
        removedNodes++
        page.component = '<main class="wrap"><h1>Imported page</h1></main>'
      }
    } else if (isPlainObject(entry.component)) {
      page.component = sanitizeComponentNode(entry.component, 1)
    } else {
      page.component = '<main class="wrap"><h1>Imported page</h1></main>'
    }

    convertedPages.push(page)
  })

  if (!convertedPages.length) {
    throw new Error('No importable pages were found in this Silex V3 project.')
  }

  const convertedStyles: Record<string, unknown>[] = []
  if (Array.isArray(raw.styles)) {
    for (const rule of raw.styles) {
      if (!isPlainObject(rule)) continue
      const nextRule: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(rule)) {
        if (['__proto__', 'constructor', 'prototype'].includes(k.toLowerCase())) continue
        if (k === 'style' && isPlainObject(v)) {
          nextRule.style = sanitizeStyleObject(v)
        } else if (k === 'mediaText' && typeof v === 'string' && /^\(max-width:\s*0px\)$/i.test(v.trim())) {
          // Repair legacy 0px media rules so desktop styles apply normally.
          continue
        } else {
          nextRule[k] = v
        }
      }
      convertedStyles.push(nextRule)
    }
  }

  const convertedAssets: Record<string, unknown>[] = []
  if (Array.isArray(raw.assets)) {
    for (const asset of raw.assets) {
      if (typeof asset === 'string') {
        if (isSilexServerAsset(asset)) { serverAssetRefs++; continue }
        if (safeImportUrl(asset)) convertedAssets.push({ type: 'image', src: asset })
        continue
      }
      if (!isPlainObject(asset) || typeof asset.src !== 'string') continue
      if (isSilexServerAsset(asset.src)) { serverAssetRefs++; continue }
      if (!safeImportUrl(asset.src)) { removedAttrs++; continue }
      const cleanAsset: Record<string, unknown> = { type: 'image', src: asset.src }
      if (typeof asset.name === 'string' && asset.name.trim()) cleanAsset.name = asset.name.trim().slice(0, 120)
      convertedAssets.push(cleanAsset)
    }
  }

  const convertedSymbols: unknown[] = []
  if (Array.isArray(raw.symbols)) {
    for (const sym of raw.symbols) {
      const cleaned = sanitizeComponentNode(sym, 1)
      if (cleaned !== undefined) convertedSymbols.push(cleaned)
    }
  }

  if (removedNodes > 0) warnings.push(`Removed ${removedNodes} unsupported or executable element(s) (scripts, SVG, custom head, or unsafe iframes).`)
  if (removedAttrs > 0) warnings.push(`Stripped ${removedAttrs} unsafe HTML attribute(s) or URL(s).`)
  if (removedCssProps > 0) warnings.push(`Removed ${removedCssProps} unsafe CSS declaration(s).`)
  if (serverAssetRefs > 0) warnings.push(`Omitted ${serverAssetRefs} Silex server-local image reference(s) (/api/website/assets/...); re-upload them in Assets.`)

  const derivedName = (
    (typeof settings.title === 'string' && settings.title.trim())
    || (typeof raw.name === 'string' && raw.name.trim())
    || (fallbackName && fallbackName.trim())
    || 'Imported Silex V3 site'
  ).slice(0, 120)

  const data: ProjectData = {
    pages: convertedPages,
    styles: convertedStyles,
    assets: convertedAssets,
    ...(convertedSymbols.length ? { symbols: convertedSymbols } : {}),
  }

  return { name: derivedName, data, warnings }
}
