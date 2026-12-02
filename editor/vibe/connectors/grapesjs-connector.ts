/**
 * @fileoverview Bidirectional GrapesJS Connector (`GetLikha/likha-plugin-grapesjs` v0.1.0).
 *
 * Imports upstream GrapesJS `ProjectData` JSON safely into Likha Web (stripping
 * scripts, unsafe attributes, and prototype pollution keys) and exports Likha
 * Web projects back to portable upstream GrapesJS JSON with an explicit
 * compatibility report for every Likha-only feature.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { ProjectData } from 'grapesjs'
import { safeEmbedSandbox, safeEmbedUrl, safeUrl, UNSAFE_CSS_RE } from '../shared/security'

const FORBIDDEN_TAGS = new Set(['script', 'object', 'embed', 'base', 'meta', 'link', 'style', 'svg', 'math'])
const FORBIDDEN_TYPES = new Set(['script', 'custom-code', 'svg'])
const URI_ATTRS = new Set(['href', 'src', 'poster', 'action', 'formaction', 'xlink:href', 'background'])
const MAX_IMPORT_NODES = 100_000
const MAX_IMPORT_DEPTH = 70

export interface GrapesJsImportResult {
  name: string
  data: ProjectData
  warnings: string[]
}

export interface GrapesJsCompatibilityReport {
  translated: string[]
  omitted: string[]
  warnings: string[]
}

export interface GrapesJsExportResult {
  filename: string
  payload: ProjectData
  json: string
  report: GrapesJsCompatibilityReport
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function slugFile(name: string): string {
  const cleaned = name.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned || 'likha-site'
}

/**
 * Safely imports an upstream GrapesJS `ProjectData` JSON object into Likha Web,
 * sanitizing executable tags, event handlers, unsafe URLs, and unsafe CSS.
 */
export function importFromGrapesJS(raw: unknown, fallbackName = 'Imported GrapesJS Site'): GrapesJsImportResult {
  if (!isPlainObject(raw) || !Array.isArray(raw.pages) || raw.pages.length === 0) {
    throw new Error('GrapesJS project JSON must contain a non-empty pages array.')
  }
  if (raw.pages.length > 100) {
    throw new Error('GrapesJS project exceeds the 100-page limit.')
  }

  const warnings: string[] = []
  let visited = 0
  let strippedNodes = 0
  let strippedAttrs = 0
  let strippedCss = 0

  const sanitizeStyle = (obj: Record<string, unknown>): Record<string, unknown> => {
    const clean: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
      if (['__proto__', 'constructor', 'prototype'].includes(k.toLowerCase())) continue
      if (typeof v === 'string' && UNSAFE_CSS_RE.test(v)) {
        strippedCss++
        continue
      }
      clean[k] = v
    }
    return clean
  }

  const sanitizeNode = (node: unknown, depth: number): unknown => {
    if (++visited > MAX_IMPORT_NODES || depth > MAX_IMPORT_DEPTH) {
      throw new Error('GrapesJS project complexity exceeds the safe import limit.')
    }
    if (Array.isArray(node)) {
      return node.map(item => sanitizeNode(item, depth + 1)).filter(item => item !== null)
    }
    if (!isPlainObject(node)) return node

    const tag = typeof node.tagName === 'string' ? node.tagName.toLowerCase() : ''
    const type = typeof node.type === 'string' ? node.type.toLowerCase() : ''
    if (FORBIDDEN_TAGS.has(tag) || FORBIDDEN_TYPES.has(type)) {
      strippedNodes++
      return null
    }

    // Validate iframe embeds against Likha's HTTPS-only sandbox policy.
    if (tag === 'iframe' || type === 'iframe') {
      const attrs = isPlainObject(node.attributes) ? node.attributes : {}
      const src = String(attrs.src ?? node.src ?? '')
      if (!safeEmbedUrl(src)) {
        strippedNodes++
        return null
      }
      const sandbox = typeof attrs.sandbox === 'string' ? attrs.sandbox : undefined
      node = {
        ...node,
        attributes: {
          ...attrs,
          sandbox: safeEmbedSandbox(sandbox) ? sandbox : 'allow-scripts allow-same-origin allow-forms allow-popups',
          referrerpolicy: 'no-referrer',
        },
      }
    }

    const out: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      const lower = key.toLowerCase()
      if (['__proto__', 'constructor', 'prototype', 'script', 'scripts', 'script-export'].includes(lower)) {
        strippedAttrs++
        continue
      }
      if (lower === 'attributes' && isPlainObject(val)) {
        const cleanAttrs: Record<string, unknown> = {}
        for (const [ak, av] of Object.entries(val)) {
          const al = ak.toLowerCase()
          if (al.startsWith('on') || al === 'srcdoc' || al === 'style') {
            strippedAttrs++
            continue
          }
          if (URI_ATTRS.has(al) && typeof av === 'string' && !safeUrl(av)) {
            strippedAttrs++
            continue
          }
          cleanAttrs[ak] = av
        }
        out[key] = cleanAttrs
      } else if (lower === 'style' && isPlainObject(val)) {
        out[key] = sanitizeStyle(val)
      } else if (lower === 'src' && typeof val === 'string' && !safeUrl(val)) {
        strippedAttrs++
      } else if (typeof val === 'object' && val !== null) {
        out[key] = sanitizeNode(val, depth + 1)
      } else {
        out[key] = val
      }
    }
    return out
  }

  const seenIds = new Set<string>()
  const cleanPages = raw.pages.map((page, index) => {
    const cleaned = sanitizeNode(page, 1)
    const obj = isPlainObject(cleaned) ? cleaned : {}
    let id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `page-${index + 1}`
    if (seenIds.has(id)) id = `${id}-${index + 1}`
    seenIds.add(id)
    // Normalize shorthand GrapesJS pages that supply `component` instead of `frames`.
    const hasFrames = Array.isArray(obj.frames) && obj.frames.length > 0
    const normalizedFrames = hasFrames
      ? obj.frames
      : [{ component: isPlainObject(obj.component) ? obj.component : { type: 'wrapper', components: [] } }]
    return {
      ...obj,
      id,
      name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : (index === 0 ? 'Home' : `Page ${index + 1}`),
      frames: normalizedFrames,
    }
  })

  const rawStyles = Array.isArray(raw.styles) ? raw.styles : []
  const cleanStyles = rawStyles
    .filter(isPlainObject)
    .map(rule => ({
      ...rule,
      ...(isPlainObject(rule.style) ? { style: sanitizeStyle(rule.style) } : {}),
    }))

  const rawAssets = Array.isArray(raw.assets) ? raw.assets : []
  const cleanAssets = rawAssets.filter(asset => {
    const src = typeof asset === 'string' ? asset : (isPlainObject(asset) && typeof asset.src === 'string' ? asset.src : '')
    if (!src || !safeUrl(src)) {
      strippedAttrs++
      return false
    }
    return true
  })

  if (strippedNodes > 0) warnings.push(`Removed ${strippedNodes} unsupported or executable node(s) (scripts, inline SVG, or unsafe iframes).`)
  if (strippedAttrs > 0) warnings.push(`Removed ${strippedAttrs} unsafe attribute(s) or asset URL(s).`)
  if (strippedCss > 0) warnings.push(`Removed ${strippedCss} unsafe CSS declaration(s).`)

  return {
    name: fallbackName.trim().slice(0, 120) || 'Imported GrapesJS Site',
    data: {
      pages: cleanPages,
      styles: cleanStyles,
      assets: cleanAssets,
      ...(Array.isArray(raw.symbols) ? { symbols: sanitizeNode(raw.symbols, 1) } : {}),
    } as ProjectData,
    warnings,
  }
}

/**
 * Exports a Likha Web project into clean, portable upstream GrapesJS
 * `ProjectData` JSON while explicitly accounting for every Likha-only feature.
 */
export function exportToGrapesJS(projectName: string, data: ProjectData): GrapesJsExportResult {
  const translated: string[] = []
  const omitted: string[] = []
  const warnings: string[] = []

  const raw = JSON.parse(JSON.stringify(data)) as Record<string, unknown>
  const pages = Array.isArray(raw.pages) ? raw.pages : []
  if (!pages.length) throw new Error('Cannot export an empty project to GrapesJS.')

  const styles: unknown[] = Array.isArray(raw.styles) ? [...raw.styles] : []

  // 1. Inline Likha design tokens into a standard :root CSS rule.
  const tokens = Array.isArray(raw.vibeTokens)
    ? raw.vibeTokens.filter((t): t is { name: string; value: string } => isPlainObject(t) && typeof t.name === 'string' && typeof t.value === 'string')
    : []
  if (tokens.length > 0) {
    const styleMap: Record<string, string> = {}
    for (const token of tokens) {
      const key = token.name.startsWith('--') ? token.name : `--${token.name}`
      styleMap[key] = token.value
    }
    // Merge into an existing :root rule to prevent duplicate :root rules across round-trips.
    const existingRoot = styles.find(
      (rule): rule is { selectors: string[]; style: Record<string, string> } =>
        isPlainObject(rule) && Array.isArray(rule.selectors) && rule.selectors.includes(':root') && isPlainObject(rule.style),
    )
    if (existingRoot) {
      Object.assign(existingRoot.style, styleMap)
    } else {
      styles.unshift({ selectors: [':root'], style: styleMap })
    }
    translated.push(`${tokens.length} Likha design token(s) inlined as a :root CSS rule`)
  }

  // 2. Account for Likha-only extensions not present in vanilla GrapesJS.
  const cms = isPlainObject(raw.vibeCms) ? raw.vibeCms : null
  if (cms && Array.isArray(cms.collections) && cms.collections.length > 0) {
    omitted.push(`vibeCms (${cms.collections.length} local CMS collection(s))`)
    warnings.push('Vanilla GrapesJS does not include Likha local CMS collections; static rendered content remains in pages, while CMS schemas were omitted.')
  }
  if (typeof raw.vibeCustomCss === 'string' && raw.vibeCustomCss.trim()) {
    omitted.push('vibeCustomCss (site-wide custom stylesheet)')
    warnings.push('Site-wide Likha Custom CSS is not part of standard GrapesJS ProjectData; load it separately in your GrapesJS canvas/export.')
  }
  if (Array.isArray(raw.vibeCssPlugins) && raw.vibeCssPlugins.length > 0) {
    omitted.push(`vibeCssPlugins (${raw.vibeCssPlugins.length} CSS plugin(s))`)
    warnings.push('Likha CSS plugins were omitted from portable GrapesJS JSON; attach their stylesheets in your target GrapesJS setup if needed.')
  }
  if (Array.isArray(raw.vibeBreakpoints) && raw.vibeBreakpoints.length > 0) {
    omitted.push(`vibeBreakpoints (${raw.vibeBreakpoints.length} custom breakpoint(s))`)
    warnings.push('Custom Likha breakpoints must be registered via deviceManager.add() in your target GrapesJS instance.')
  }

  const payload: ProjectData = {
    pages,
    styles,
    assets: Array.isArray(raw.assets) ? raw.assets : [],
    ...(Array.isArray(raw.symbols) ? { symbols: raw.symbols } : {}),
  } as ProjectData

  return {
    filename: `${slugFile(projectName)}.grapesjs.json`,
    payload,
    json: JSON.stringify(payload, null, 2),
    report: { translated, omitted, warnings },
  }
}
