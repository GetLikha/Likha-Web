/**
 * @fileoverview Bidirectional Silex V3 Connector (`GetLikha/likha-plugin-silex` v0.1.0).
 *
 * Wraps and extends Silex V3 (`website.json`) import with clean export back to
 * Silex V3 format, translating Likha design tokens into standard `:root` style
 * rules and transparently reporting Likha-only features in `warnings`.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { ProjectData } from 'grapesjs'
import { convertSilexV3Project, isSilexV3Project, SilexV3ImportResult } from '../silex-v3-import'

export { convertSilexV3Project, isSilexV3Project }
export type { SilexV3ImportResult }

export interface SilexV3ExportResult {
  filename: string
  payload: Record<string, unknown>
  json: string
  warnings: string[]
}

const LIKHA_ONLY_KEYS = new Set([
  'vibeCms',
  'vibeTokens',
  'vibeCustomCss',
  'vibeCssPlugins',
  'vibeBreakpoints',
  'vibeMeta',
])

function slugFile(name: string): string {
  const cleaned = name.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned || 'likha-site'
}

/**
 * Checks whether any component node uses Likha interactive motion classes so
 * the Silex V3 export can warn that those animations require `likha-motion.js`.
 */
function hasLikhaMotionClasses(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false
  if (Array.isArray(node)) return node.some(hasLikhaMotionClasses)
  const record = node as Record<string, unknown>
  if (Array.isArray(record.classes)) {
    for (const cls of record.classes) {
      const name = typeof cls === 'string' ? cls : (cls && typeof cls === 'object' ? String((cls as Record<string, unknown>).name || '') : '')
      if (/^likha-(?:motion|hover|anim)-/.test(name)) return true
    }
  }
  return Object.values(record).some(hasLikhaMotionClasses)
}

/**
 * Exports a Likha Web project to an upstream Silex V3 `website.json` payload.
 *
 * - Compiles Likha `vibeTokens` into a standard `:root` CSS rule.
 * - Preserves pages, frames, styles, assets, and symbols cleanly.
 * - Strips Likha-private extensions and lists every lossy/unsupported feature
 *   in `warnings` so users know exactly what changed.
 */
export function exportToSilexV3(projectName: string, data: ProjectData): SilexV3ExportResult {
  const warnings: string[] = []
  const raw = JSON.parse(JSON.stringify(data)) as Record<string, unknown>
  const pages = Array.isArray(raw.pages) ? raw.pages : []
  if (!pages.length) throw new Error('Cannot export an empty project to Silex V3.')

  const styles: unknown[] = Array.isArray(raw.styles) ? [...raw.styles] : []

  // Translate Likha design tokens into a portable :root CSS variable rule.
  const tokens = Array.isArray(raw.vibeTokens)
    ? raw.vibeTokens.filter((t): t is { name: string; value: string } => Boolean(t && typeof t === 'object' && typeof (t as Record<string, unknown>).name === 'string' && typeof (t as Record<string, unknown>).value === 'string'))
    : []
  if (tokens.length) {
    const tokenStyle: Record<string, string> = {}
    for (const token of tokens) {
      const varName = token.name.startsWith('--') ? token.name : `--${token.name}`
      tokenStyle[varName] = token.value
    }
    // Merge into an existing :root rule to avoid duplicating :root on repeated round-trips.
    const existingRoot = styles.find(
      (rule): rule is { selectors: string[]; style: Record<string, string> } =>
        Boolean(rule && typeof rule === 'object' && Array.isArray((rule as Record<string, unknown>).selectors)
          && ((rule as Record<string, unknown>).selectors as unknown[]).includes(':root')
          && (rule as Record<string, unknown>).style && typeof (rule as Record<string, unknown>).style === 'object'),
    )
    if (existingRoot) {
      Object.assign(existingRoot.style, tokenStyle)
    } else {
      styles.unshift({ selectors: [':root'], style: tokenStyle })
    }
    warnings.push(`Translated ${tokens.length} Likha design token(s) into a standard :root CSS rule.`)
  }

  // Account for Likha-only extensions transparently rather than silently dropping them.
  const cms = raw.vibeCms as { collections?: unknown[] } | undefined
  if (cms && Array.isArray(cms.collections) && cms.collections.length > 0) {
    warnings.push(`Omitted ${cms.collections.length} Likha local CMS collection(s); Silex V3 uses external dataSources instead.`)
  }
  if (typeof raw.vibeCustomCss === 'string' && raw.vibeCustomCss.trim()) {
    warnings.push('Site-wide Likha Custom CSS is not natively stored in Silex V3 website.json; copy it into Silex custom CSS settings if needed.')
  }
  if (Array.isArray(raw.vibeCssPlugins) && raw.vibeCssPlugins.length > 0) {
    warnings.push(`Omitted ${raw.vibeCssPlugins.length} Likha CSS plugin(s); export static CSS or re-add equivalent styles in Silex V3.`)
  }
  if (hasLikhaMotionClasses(pages)) {
    warnings.push('Elements use Likha motion/hover classes (likha-motion-* / likha-hover-*); include likha-motion.js or equivalent CSS in Silex V3 to keep those effects.')
  }

  // Strip Likha-private top-level properties from the Silex V3 envelope.
  for (const key of LIKHA_ONLY_KEYS) delete raw[key]

  const payload: Record<string, unknown> = {
    pages,
    styles,
    assets: Array.isArray(raw.assets) ? raw.assets : [],
    symbols: Array.isArray(raw.symbols) ? raw.symbols : [],
    settings: {
      title: projectName.trim() || 'Likha Web Site',
      exportedFrom: 'likha-plugin-silex@0.1.0',
    },
  }

  return {
    filename: `${slugFile(projectName)}.silex-v3.website.json`,
    payload,
    json: JSON.stringify(payload, null, 2),
    warnings,
  }
}
