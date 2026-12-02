/**
 * @fileoverview Penpot Importer Connector (`GetLikha/likha-plugin-penpot` v0.1.0).
 *
 * Translates Penpot `.penpot` ZIP archives or exported Penpot JSON page trees
 * directly into editable, sanitized Likha Web `ProjectData` (pages, Flex/Grid
 * containers, styled blocks, semantic headings/paragraphs, raster assets, and
 * design tokens), returning transparent warnings for unsupported vector ops.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { unzipSync, strFromU8 } from 'fflate'
import type { ProjectData } from 'grapesjs'
import { safeUrl } from '../shared/security'

const MAX_PENPOT_ZIP_BYTES = 15 * 1024 * 1024
const MAX_PENPOT_IMAGE_BYTES = 1024 * 1024
const MAX_PENPOT_NODES = 25_000
const MAX_PENPOT_DEPTH = 40
const SAFE_COLOR_RE = /^(?:#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|transparent)$/i

export interface PenpotImportResult {
  name: string
  data: ProjectData
  warnings: string[]
  stats: {
    pages: number
    elements: number
    tokens: number
  }
}

interface PenpotFill {
  fillColor?: string
  fillOpacity?: number
}

interface PenpotStroke {
  strokeColor?: string
  strokeWidth?: number
  strokeStyle?: string
}

interface PenpotObject {
  id: string
  name?: string
  type?: string
  parentId?: string
  shapes?: string[]
  width?: number
  height?: number
  rx?: number
  r1?: number
  r2?: number
  r3?: number
  r4?: number
  opacity?: number
  fills?: PenpotFill[]
  fillColor?: string
  strokes?: PenpotStroke[]
  layout?: string
  layoutFlexDir?: string
  layoutWrapType?: string
  layoutGap?: { rowGap?: number; columnGap?: number }
  layoutPadding?: { p1?: number; p2?: number; p3?: number; p4?: number }
  layoutJustifyContent?: string
  layoutAlignItems?: string
  layoutGridColumns?: unknown[]
  content?: unknown
  metadata?: { id?: string; mtype?: string }
}

interface PenpotPage {
  id?: string
  name?: string
  objects?: Record<string, PenpotObject>
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function safeColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return SAFE_COLOR_RE.test(trimmed) ? trimmed : null
}

function px(value: unknown): string | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? `${Math.round(value)}px` : undefined
}

function extractPenpotText(content: unknown): { text: string; fontSize?: number; fontFamily?: string; fontWeight?: string; color?: string; textAlign?: string } {
  const pieces: string[] = []
  let fontSize: number | undefined
  let fontFamily: string | undefined
  let fontWeight: string | undefined
  let color: string | undefined
  let textAlign: string | undefined

  const walk = (node: unknown, depth = 0): void => {
    if (depth > 15 || !node) return
    if (typeof node === 'string') { pieces.push(node); return }
    if (Array.isArray(node)) { node.forEach(child => walk(child, depth + 1)); return }
    if (!isPlainObject(node)) return
    if (typeof node.text === 'string') pieces.push(node.text)
    if (!fontSize && (typeof node.fontSize === 'number' || typeof node.fontSize === 'string')) {
      const parsed = Number(node.fontSize)
      if (Number.isFinite(parsed) && parsed > 0) fontSize = parsed
    }
    if (!fontFamily && typeof node.fontFamily === 'string' && /^[a-zA-Z0-9\s,'"-]{1,80}$/.test(node.fontFamily)) {
      fontFamily = node.fontFamily
    }
    if (!fontWeight && (typeof node.fontWeight === 'string' || typeof node.fontWeight === 'number')) {
      const w = String(node.fontWeight).trim()
      if (/^(?:[1-9]00|normal|bold)$/.test(w)) fontWeight = w
    }
    if (!textAlign && typeof node.textAlign === 'string' && ['left', 'center', 'right', 'justify'].includes(node.textAlign)) {
      textAlign = node.textAlign
    }
    if (!color && Array.isArray(node.fills) && node.fills.length > 0 && isPlainObject(node.fills[0])) {
      color = safeColor(node.fills[0].fillColor) ?? undefined
    } else if (!color && typeof node.fillColor === 'string') {
      color = safeColor(node.fillColor) ?? undefined
    }
    if (Array.isArray(node.children)) walk(node.children, depth + 1)
  }

  walk(content)
  return { text: pieces.join(' ').replace(/\s+/g, ' ').trim(), fontSize, fontFamily, fontWeight, color, textAlign }
}

function mapFlexAlign(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const map: Record<string, string> = {
    start: 'flex-start',
    end: 'flex-end',
    center: 'center',
    stretch: 'stretch',
    'space-between': 'space-between',
    'space-around': 'space-around',
    'space-evenly': 'space-evenly',
  }
  return map[value]
}

function mapFlexDirection(value: unknown): string {
  switch (value) {
  case 'column': return 'column'
  case 'column-reverse':
  case 'reverse-column': return 'column-reverse'
  case 'row-reverse':
  case 'reverse-row': return 'row-reverse'
  default: return 'row'
  }
}

function buildObjectStyle(obj: PenpotObject): Record<string, string> {
  const style: Record<string, string> = {}

  // Background fill (skip transparent root canvas fills).
  const firstFill = Array.isArray(obj.fills) && obj.fills.length ? obj.fills[0] : undefined
  const bg = safeColor(firstFill?.fillColor ?? obj.fillColor)
  if (bg) style['background-color'] = bg

  if (typeof obj.opacity === 'number' && Number.isFinite(obj.opacity) && obj.opacity >= 0 && obj.opacity < 1) {
    style.opacity = String(Math.round(obj.opacity * 100) / 100)
  }

  // Border / stroke
  const firstStroke = Array.isArray(obj.strokes) && obj.strokes.length ? obj.strokes[0] : undefined
  const strokeColor = safeColor(firstStroke?.strokeColor)
  const strokeWidth = typeof firstStroke?.strokeWidth === 'number' && firstStroke.strokeWidth > 0 ? Math.min(24, Math.round(firstStroke.strokeWidth)) : 0
  if (strokeColor && strokeWidth > 0) {
    style.border = `${strokeWidth}px solid ${strokeColor}`
  }

  // Corner radius
  if (typeof obj.rx === 'number' && obj.rx > 0) {
    style['border-radius'] = `${Math.round(obj.rx)}px`
  } else if (typeof obj.r1 === 'number' || typeof obj.r2 === 'number' || typeof obj.r3 === 'number' || typeof obj.r4 === 'number') {
    const r = [obj.r1 || 0, obj.r2 || 0, obj.r3 || 0, obj.r4 || 0].map(n => `${Math.max(0, Math.round(n))}px`).join(' ')
    if (r !== '0px 0px 0px 0px') style['border-radius'] = r
  }

  // Flex / Grid auto-layout translation
  if (obj.layout === 'flex') {
    style.display = 'flex'
    style['flex-direction'] = mapFlexDirection(obj.layoutFlexDir)
    if (obj.layoutWrapType === 'wrap') style['flex-wrap'] = 'wrap'
    const jc = mapFlexAlign(obj.layoutJustifyContent)
    const ai = mapFlexAlign(obj.layoutAlignItems)
    if (jc) style['justify-content'] = jc
    if (ai) style['align-items'] = ai
    const gap = obj.layoutGap?.rowGap ?? obj.layoutGap?.columnGap
    if (typeof gap === 'number' && gap > 0) style.gap = `${Math.round(gap)}px`
  } else if (obj.layout === 'grid') {
    style.display = 'grid'
    const cols = Array.isArray(obj.layoutGridColumns) && obj.layoutGridColumns.length ? obj.layoutGridColumns.length : 2
    style['grid-template-columns'] = `repeat(${Math.min(12, cols)}, minmax(0, 1fr))`
    const gap = obj.layoutGap?.rowGap ?? obj.layoutGap?.columnGap
    if (typeof gap === 'number' && gap > 0) style.gap = `${Math.round(gap)}px`
  }

  if (obj.layoutPadding) {
    const { p1 = 0, p2 = 0, p3 = 0, p4 = 0 } = obj.layoutPadding
    if (p1 || p2 || p3 || p4) {
      style.padding = `${Math.round(p1)}px ${Math.round(p2)}px ${Math.round(p3)}px ${Math.round(p4)}px`
    }
  }

  const w = px(obj.width)
  if (w && obj.type !== 'frame') style['max-width'] = w
  const h = px(obj.height)
  if (h && obj.type === 'rect') style['min-height'] = h

  return style
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function extractPenpotPayload(input: Uint8Array | Record<string, unknown>): {
  raw: Record<string, unknown>
  media: Map<string, string>
  warnings: string[]
} {
  const media = new Map<string, string>()
  const warnings: string[] = []

  if (!(input instanceof Uint8Array)) {
    return { raw: input, media, warnings }
  }
  if (input.byteLength === 0) {
    throw new Error('The selected .penpot file is empty.')
  }
  if (input.byteLength > MAX_PENPOT_ZIP_BYTES) {
    throw new Error('Penpot archive exceeds the 15 MiB safe import limit.')
  }
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(input)
  } catch {
    throw new Error('This .penpot file is corrupted or is not a valid ZIP archive.')
  }
  const fileNames = Object.keys(files)

  // Extract supported raster images from `objects/` or `media/` inside the .penpot ZIP.
  for (const name of fileNames) {
    if (!/\.(png|jpe?g|webp|gif)$/i.test(name)) continue
    const bytes = files[name]
    if (!bytes || bytes.byteLength === 0 || bytes.byteLength > MAX_PENPOT_IMAGE_BYTES) continue
    const ext = name.split('.').pop()!.toLowerCase()
    const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`
    const id = name.split('/').pop()!.replace(/\.[^.]+$/, '')
    const dataUri = `data:${mime};base64,${bytesToBase64(bytes)}`
    if (safeUrl(dataUri)) media.set(id, dataUri)
  }

  // Locate main JSON document (Penpot exports use manifest.json + files/*.json or single *.json).
  const jsonCandidates = fileNames.filter(n => n.endsWith('.json') && !n.endsWith('manifest.json'))
  if (!jsonCandidates.length) {
    throw new Error('Could not find Penpot page JSON inside this .penpot archive.')
  }
  const mergedPages: Record<string, PenpotPage> = {}
  let rootName = 'Imported Penpot Design'
  const colors: Record<string, unknown> = {}

  for (const candidate of jsonCandidates) {
    try {
      const parsed: unknown = JSON.parse(strFromU8(files[candidate]))
      if (!isPlainObject(parsed)) continue
      if (typeof parsed.name === 'string' && parsed.name.trim()) rootName = parsed.name.trim()
      if (isPlainObject(parsed.colors)) Object.assign(colors, parsed.colors)
      const dataObj = isPlainObject(parsed.data) ? parsed.data : parsed
      if (isPlainObject(dataObj.pagesIndex)) {
        for (const [pid, page] of Object.entries(dataObj.pagesIndex)) {
          if (isPlainObject(page)) mergedPages[pid] = page as PenpotPage
        }
      } else if (isPlainObject(parsed.objects)) {
        mergedPages[candidate] = parsed as PenpotPage
      }
    } catch {
      warnings.push(`Skipped unreadable JSON entry "${candidate}" inside archive.`)
    }
  }

  return { raw: { name: rootName, pagesIndex: mergedPages, colors }, media, warnings }
}

/**
 * Translates a Penpot `.penpot` ZIP archive (`Uint8Array`) or Penpot JSON object
 * into a sanitized Likha Web `ProjectData` payload with design tokens and a
 * transparent compatibility report.
 */
export function importFromPenpot(
  input: Uint8Array | Record<string, unknown>,
  fallbackName = 'Imported Penpot Design',
): PenpotImportResult {
  const { raw, media, warnings } = extractPenpotPayload(input)
  const dataObj = isPlainObject(raw.data) ? raw.data : raw
  const pagesIndex = isPlainObject(dataObj.pagesIndex) ? dataObj.pagesIndex : null
  const pageList: PenpotPage[] = pagesIndex
    ? Object.values(pagesIndex).filter((p): p is PenpotPage => isPlainObject(p))
    : (Array.isArray(dataObj.pages) ? dataObj.pages.filter((p): p is PenpotPage => isPlainObject(p)) : [])

  if (!pageList.length) {
    throw new Error('Penpot file contains no pages or artboards to import.')
  }

  let elementCount = 0
  let unsupportedVectors = 0
  const assets: Array<{ type: 'image'; src: string; name: string }> = []
  const addedAssetSrcs = new Set<string>()

  const convertObject = (
    objects: Record<string, PenpotObject>,
    id: string,
    depth: number,
  ): Record<string, unknown> | null => {
    if (++elementCount > MAX_PENPOT_NODES || depth > MAX_PENPOT_DEPTH) {
      throw new Error('Penpot design exceeds the safe import complexity limit.')
    }
    const obj = objects[id]
    if (!obj || typeof obj !== 'object') return null

    const type = (obj.type || '').toLowerCase()
    if (type === 'path' || type === 'bool' || type === 'svg-raw') {
      unsupportedVectors++
      return null
    }

    const style = buildObjectStyle(obj)
    const children = Array.isArray(obj.shapes)
      ? obj.shapes.map(childId => convertObject(objects, childId, depth + 1)).filter((c): c is Record<string, unknown> => c !== null)
      : []

    if (type === 'text') {
      const info = extractPenpotText(obj.content)
      if (!info.text) return null
      const tagName = info.fontSize && info.fontSize >= 28 ? 'h1' : info.fontSize && info.fontSize >= 20 ? 'h2' : 'p'
      if (info.fontSize) style['font-size'] = `${Math.round(info.fontSize)}px`
      if (info.fontFamily) style['font-family'] = info.fontFamily
      if (info.fontWeight) style['font-weight'] = info.fontWeight
      if (info.color) style.color = info.color
      if (info.textAlign) style['text-align'] = info.textAlign
      return {
        tagName,
        type: 'text',
        content: info.text,
        style,
      }
    }

    if (type === 'image') {
      const mediaId = obj.metadata?.id
      const src = mediaId ? media.get(mediaId) : undefined
      if (!src) {
        warnings.push(`Image "${obj.name || id}" had no embedded raster media and was replaced with an empty placeholder container.`)
        return { tagName: 'div', style: { ...style, 'min-height': px(obj.height) || '120px' } }
      }
      if (!addedAssetSrcs.has(src)) {
        addedAssetSrcs.add(src)
        assets.push({ type: 'image', src, name: (obj.name || `penpot-image-${assets.length + 1}`).slice(0, 80) })
      }
      return {
        tagName: 'img',
        type: 'image',
        attributes: { src, alt: (obj.name || 'Imported image').slice(0, 120) },
        style,
      }
    }

    return {
      tagName: type === 'frame' ? 'section' : 'div',
      style,
      ...(children.length ? { components: children } : {}),
    }
  }

  const likhaPages = pageList.slice(0, 20).map((page, index) => {
    const objects = isPlainObject(page.objects) ? (page.objects as Record<string, PenpotObject>) : {}
    // Penpot stores the root canvas at UUID 00000000-0000-0000-0000-000000000000 or parentId === id.
    const rootObj = objects['00000000-0000-0000-0000-000000000000']
      ?? Object.values(objects).find(o => o && o.id === o.parentId)
    const topIds = rootObj && Array.isArray(rootObj.shapes)
      ? rootObj.shapes
      : Object.values(objects).filter(o => o && o.type === 'frame').map(o => o.id)

    const bodyComponents = topIds
      .map(id => convertObject(objects, id, 1))
      .filter((c): c is Record<string, unknown> => c !== null)

    return {
      id: `penpot-page-${index + 1}`,
      name: (typeof page.name === 'string' && page.name.trim()) ? page.name.trim().slice(0, 80) : (index === 0 ? 'Home' : `Page ${index + 1}`),
      frames: [{
        component: {
          type: 'wrapper',
          components: [{
            tagName: 'main',
            components: bodyComponents.length
              ? bodyComponents
              : [{ tagName: 'section', components: [{ tagName: 'h1', type: 'text', content: page.name || 'Imported Page' }] }],
          }],
        },
      }],
    }
  })

  // Extract Penpot library colors into Likha Web design tokens (deduplicating colliding slugs).
  const vibeTokens: Array<{ id: string; name: string; value: string; category: 'color' }> = []
  const usedTokenNames = new Set<string>()
  const rawColors = isPlainObject(raw.colors) ? raw.colors : (isPlainObject(dataObj.colors) ? dataObj.colors : {})
  for (const [key, item] of Object.entries(rawColors)) {
    if (!isPlainObject(item)) continue
    const val = safeColor(item.color)
    if (!val) continue
    const baseName = `--penpot-${String(item.name || key).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'color'}`
    let tokenName = baseName
    for (let suffix = 2; usedTokenNames.has(tokenName); suffix++) tokenName = `${baseName}-${suffix}`
    usedTokenNames.add(tokenName)
    vibeTokens.push({ id: `penpot-${vibeTokens.length + 1}`, name: tokenName, value: val, category: 'color' })
  }

  if (unsupportedVectors > 0) {
    warnings.push(`Omitted ${unsupportedVectors} complex vector path / boolean / raw SVG shape(s) that do not map directly to static HTML blocks.`)
  }
  if (pageList.length > 20) {
    warnings.push(`Imported the first 20 of ${pageList.length} Penpot pages to keep project size lightweight.`)
  }

  const projectName = (typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : fallbackName).slice(0, 120)

  return {
    name: projectName,
    data: {
      pages: likhaPages,
      styles: [],
      assets,
      ...(vibeTokens.length ? { vibeTokens } : {}),
    } as ProjectData,
    warnings,
    stats: {
      pages: likhaPages.length,
      elements: elementCount,
      tokens: vibeTokens.length,
    },
  }
}
