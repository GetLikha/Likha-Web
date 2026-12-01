/**
 * @fileoverview Custom CSS Plugin engine for Likha Web.
 *
 * Manages curated built-in CSS packs, user-imported `.css` stylesheets, and
 * `.likha-plugin.json` manifests (validated CSS + optional reusable HTML blocks),
 * injecting active styles into the script-disabled GrapesJS canvas and static exports.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import { BODY_CANVAS_CLASS, BODY_TAG_SELECTOR_RE } from '~/editor/grapesjs/body-remap'
import { safeHtml } from './project-format'
import {
  MAX_CSS_PLUGINS,
  MAX_CSS_PLUGIN_BLOCKS,
  MAX_CSS_PLUGIN_BYTES,
  UNSAFE_CSS_RE,
  utf8ByteLength,
} from './shared/security'

export interface CssPluginBlock {
  id: string
  label: string
  content: string
}

export interface CssPlugin {
  format: 'likha-css-plugin'
  version: 1
  id: string
  name: string
  description: string
  author: string
  enabled: boolean
  css: string
  blocks: CssPluginBlock[]
}

export const MAX_PLUGINS = MAX_CSS_PLUGINS
export const MAX_PLUGIN_CSS_BYTES = MAX_CSS_PLUGIN_BYTES
export const MAX_PLUGIN_BLOCKS = MAX_CSS_PLUGIN_BLOCKS

export const BUILTIN_CSS_PLUGINS: CssPlugin[] = [
  {
    format: 'likha-css-plugin',
    version: 1,
    id: 'likha-glassmorphism',
    name: 'Glassmorphism UI',
    description: 'Frosted translucent cards and badges with backdrop blur.',
    author: 'Likha',
    enabled: false,
    css: '.likha-glass{background:rgba(255,255,255,.68);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.45);border-radius:14px;box-shadow:0 8px 32px rgba(10,17,19,.1);padding:28px}.likha-glass-dark{background:rgba(10,17,19,.62);color:#fff;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:28px}',
    blocks: [
      { id: 'glass-card', label: 'Glass card', content: '<article class="likha-glass"><h3>Frosted surface</h3><p>Place over a gradient or photo background for a crisp glass effect.</p></article>' },
    ],
  },
  {
    format: 'likha-css-plugin',
    version: 1,
    id: 'likha-gradient-mesh',
    name: 'Gradient Text & Mesh',
    description: 'Vibrant gradient headline text and layered mesh hero backgrounds.',
    author: 'Likha',
    enabled: false,
    css: '.likha-text-gradient{background:linear-gradient(120deg,#0038a8,#ce1126 55%,#fbd116);-webkit-background-clip:text;background-clip:text;color:transparent}.likha-mesh-bg{background-color:#f6f8f9;background-image:radial-gradient(at 15% 20%,rgba(0,56,168,.16),transparent 55%),radial-gradient(at 85% 25%,rgba(206,17,38,.12),transparent 50%),radial-gradient(at 50% 85%,rgba(251,209,22,.18),transparent 55%)}',
    blocks: [
      { id: 'gradient-hero', label: 'Mesh gradient hero', content: '<section class="wrap likha-mesh-bg" style="border-radius:16px;padding:72px 32px;text-align:center"><h2 class="likha-text-gradient" style="font-size:clamp(2rem,5vw,3.5rem)">Stand out effortlessly.</h2><p class="lead" style="margin:0 auto">Layered CSS gradients with zero image weight.</p></section>' },
    ],
  },
  {
    format: 'likha-css-plugin',
    version: 1,
    id: 'likha-editorial-prose',
    name: 'Editorial Typography',
    description: 'Magazine-style balanced headings, drop caps, and pull quotes.',
    author: 'Likha',
    enabled: false,
    css: '.likha-prose{max-width:68ch;margin:0 auto;font-size:1.08rem;line-height:1.75}.likha-prose h1,.likha-prose h2,.likha-prose h3{text-wrap:balance}.likha-dropcap::first-letter{float:left;font-size:3.4rem;line-height:.85;padding-right:10px;font-weight:700;color:var(--color-brand,#0038a8)}.likha-pullquote{border-left:4px solid var(--color-brand,#0038a8);padding:12px 24px;margin:28px 0;font-size:1.35rem;font-style:italic}',
    blocks: [
      { id: 'pull-quote', label: 'Editorial pull quote', content: '<blockquote class="likha-pullquote">“Good design is as little design as possible — clear, honest, and built to last.”</blockquote>' },
    ],
  },
  {
    format: 'likha-css-plugin',
    version: 1,
    id: 'likha-neo-brutal',
    name: 'Neo-Brutalist Cards',
    description: 'High-contrast ink borders and crisp offset hard shadows.',
    author: 'Likha',
    enabled: false,
    css: '.likha-brutal-card{background:#fff;color:#0a1113;border:2px solid #0a1113;box-shadow:6px 6px 0 #0a1113;padding:24px;border-radius:4px}.likha-brutal-btn{display:inline-block;padding:12px 22px;background:#fbd116;color:#0a1113;font-weight:700;border:2px solid #0a1113;box-shadow:4px 4px 0 #0a1113;text-decoration:none;transition:transform .15s ease,box-shadow .15s ease}.likha-brutal-btn:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 #0a1113}',
    blocks: [
      { id: 'brutal-card', label: 'Brutalist card', content: '<article class="likha-brutal-card"><h3>Bold &amp; direct</h3><p>Crisp borders and hard offset shadows with zero JavaScript.</p><a class="likha-brutal-btn" href="#">Take action</a></article>' },
    ],
  },
]

/** Validates plugin CSS size (<= 64 KiB) and rejects unsafe CSS directives. */
export function validatePluginCss(raw: string): string {
  const css = raw.trim()
  if (!css) throw new Error('Plugin CSS cannot be empty.')
  if (utf8ByteLength(css) > MAX_PLUGIN_CSS_BYTES) throw new Error('A CSS plugin cannot exceed 64 KiB.')
  if (UNSAFE_CSS_RE.test(css)) throw new Error('Plugin CSS cannot contain </style>, @import, javascript:, or expression().')
  return css
}

export function normalizePluginId(raw: string): string {
  const slug = raw.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)
  if (!slug) throw new Error('Plugin identifier must contain letters or numbers.')
  return slug
}

export function validateCssPlugin(input: {
  id?: string
  name: string
  description?: string
  author?: string
  enabled?: boolean
  css: string
  blocks?: Array<{ id?: string; label: string; content: string }>
}): CssPlugin {
  const name = input.name.trim().slice(0, 64)
  if (!name) throw new Error('Plugin name is required.')
  const id = normalizePluginId(input.id || name)
  const css = validatePluginCss(input.css)
  const description = (input.description || '').trim().slice(0, 200)
  const author = (input.author || 'Custom').trim().slice(0, 64)
  const blocks: CssPluginBlock[] = []
  if (Array.isArray(input.blocks)) {
    for (const blk of input.blocks.slice(0, MAX_PLUGIN_BLOCKS)) {
      if (!blk || typeof blk !== 'object') continue
      const label = String(blk.label || '').trim().slice(0, 48)
      const content = String(blk.content || '').trim()
      if (!label || !content) continue
      safeHtml(content)
      blocks.push({ id: normalizePluginId(blk.id || `${id}-${label}`), label, content })
    }
  }
  return {
    format: 'likha-css-plugin',
    version: 1,
    id,
    name,
    description,
    author,
    enabled: input.enabled !== false,
    css,
    blocks,
  }
}

export function parseCssPluginFile(filename: string, text: string): CssPlugin {
  const trimmed = text.trim()
  if (filename.toLowerCase().endsWith('.css') || !trimmed.startsWith('{')) {
    const baseName = filename.replace(/\.css$/i, '').replace(/[-_]+/g, ' ').trim() || 'Imported CSS plugin'
    return validateCssPlugin({ name: baseName, description: `Imported from ${filename}`, css: trimmed, enabled: true })
  }
  const parsed = JSON.parse(trimmed) as Record<string, unknown>
  if (parsed.format !== 'likha-css-plugin' || parsed.version !== 1) {
    throw new Error('Unsupported plugin manifest. Expected format "likha-css-plugin" version 1, or a raw .css file.')
  }
  return validateCssPlugin({
    id: typeof parsed.id === 'string' ? parsed.id : undefined,
    name: String(parsed.name || ''),
    description: typeof parsed.description === 'string' ? parsed.description : '',
    author: typeof parsed.author === 'string' ? parsed.author : 'Community',
    enabled: parsed.enabled !== false,
    css: String(parsed.css || ''),
    blocks: Array.isArray(parsed.blocks) ? (parsed.blocks as Array<{ id?: string; label: string; content: string }>) : [],
  })
}

export function sanitizeCssPlugins(raw: unknown): CssPlugin[] {
  if (!Array.isArray(raw)) return []
  const result: CssPlugin[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object' || result.length >= MAX_PLUGINS) continue
    const rec = item as Record<string, unknown>
    try {
      const plugin = validateCssPlugin({
        id: typeof rec.id === 'string' ? rec.id : undefined,
        name: String(rec.name || ''),
        description: typeof rec.description === 'string' ? rec.description : '',
        author: typeof rec.author === 'string' ? rec.author : 'Custom',
        enabled: rec.enabled !== false,
        css: String(rec.css || ''),
        blocks: Array.isArray(rec.blocks) ? (rec.blocks as Array<{ id?: string; label: string; content: string }>) : [],
      })
      if (!seen.has(plugin.id)) {
        seen.add(plugin.id)
        result.push(plugin)
      }
    } catch {
      // Ignore malformed plugin entries during project load.
    }
  }
  return result
}

export function buildActivePluginsCss(plugins: CssPlugin[]): string {
  return plugins.filter(p => p.enabled).map(p => `/* Plugin: ${p.name.replace(/\*\//g, '')} */\n${p.css}`).join('\n')
}

export class CssPluginManager {
  private plugins: CssPlugin[] = []
  private mountedBlockIds = new Set<string>()
  private editor: Editor

  constructor(editor: Editor) {
    this.editor = editor
    editor.on('project:get', ({ project }: { project: Record<string, unknown> }) => {
      if (this.plugins.length) project.vibeCssPlugins = this.plugins.map(p => ({ ...p, blocks: p.blocks.map(b => ({ ...b })) }))
      else delete project.vibeCssPlugins
    })
    editor.on('project:load', ({ project }: { project: Record<string, unknown> }) => {
      this.plugins = sanitizeCssPlugins(project.vibeCssPlugins)
      this.syncAll()
    })
    editor.on('canvas:frame:load:body page:select', () => this.syncCanvasCss())
  }

  list(): CssPlugin[] {
    return this.plugins.map(p => ({ ...p, blocks: p.blocks.map(b => ({ ...b })) }))
  }

  install(plugin: CssPlugin): CssPlugin {
    const valid = validateCssPlugin(plugin)
    const idx = this.plugins.findIndex(p => p.id === valid.id)
    if (idx >= 0) {
      this.plugins[idx] = valid
    } else {
      if (this.plugins.length >= MAX_PLUGINS) throw new Error(`You can install up to ${MAX_PLUGINS} CSS plugins per project.`)
      this.plugins.push(valid)
    }
    this.syncAll()
    return valid
  }

  toggle(id: string, enabled?: boolean): boolean {
    const target = this.plugins.find(p => p.id === id)
    if (!target) return false
    target.enabled = enabled ?? !target.enabled
    this.syncAll()
    return target.enabled
  }

  remove(id: string): boolean {
    const before = this.plugins.length
    this.plugins = this.plugins.filter(p => p.id !== id)
    if (this.plugins.length === before) return false
    this.syncAll()
    return true
  }

  toCss(): string {
    return buildActivePluginsCss(this.plugins)
  }

  private syncAll(): void {
    this.syncCanvasCss()
    this.syncBlocks()
  }

  syncCanvasCss(): void {
    const doc = this.editor.Canvas?.getDocument?.()
    if (!doc?.head) return
    let tag = doc.getElementById('vibe-css-plugins') as HTMLStyleElement | null
    const css = this.toCss()
    if (!css) {
      if (tag) tag.textContent = ''
      return
    }
    if (!tag) {
      tag = doc.createElement('style')
      tag.id = 'vibe-css-plugins'
      doc.head.append(tag)
    }
    tag.textContent = css.replace(BODY_TAG_SELECTOR_RE, `$1.${BODY_CANVAS_CLASS}`)
  }

  private syncBlocks(): void {
    const wanted = new Map<string, { label: string; content: string }>()
    for (const plugin of this.plugins) {
      if (!plugin.enabled) continue
      for (const blk of plugin.blocks) {
        wanted.set(`plugin-${plugin.id}-${blk.id}`, { label: blk.label, content: blk.content })
      }
    }
    for (const oldId of [...this.mountedBlockIds]) {
      if (!wanted.has(oldId)) {
        this.editor.Blocks.remove(oldId)
        this.mountedBlockIds.delete(oldId)
      }
    }
    for (const [blockId, def] of wanted) {
      if (!this.editor.Blocks.get(blockId)) {
        this.editor.Blocks.add(blockId, { label: def.label, category: 'Plugins', content: def.content })
      }
      this.mountedBlockIds.add(blockId)
    }
  }
}
