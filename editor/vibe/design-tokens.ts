/**
 * @fileoverview Global CSS custom-property design token manager (`vibeTokens`).
 *
 * Persists color, font, and size tokens in project data, validates names/values
 * against CSS injection, and syncs `:root` variables into the canvas and exports.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'

export type TokenKind = 'color' | 'font' | 'size'

export interface DesignToken {
  name: string
  label: string
  kind: TokenKind
  value: string
}

export const DEFAULT_TOKENS: DesignToken[] = [
  { name: '--color-brand', label: 'Brand primary', kind: 'color', value: '#0038a8' },
  { name: '--color-accent', label: 'Accent', kind: 'color', value: '#087c69' },
  { name: '--color-surface', label: 'Surface', kind: 'color', value: '#ffffff' },
  { name: '--color-ink', label: 'Text ink', kind: 'color', value: '#18232a' },
  { name: '--font-heading', label: 'Heading font', kind: 'font', value: 'system-ui, sans-serif' },
  { name: '--font-body', label: 'Body font', kind: 'font', value: 'system-ui, sans-serif' },
  { name: '--radius-base', label: 'Corner radius', kind: 'size', value: '6px' },
  { name: '--space-section', label: 'Section padding', kind: 'size', value: '64px' },
]

export const MAX_TOKENS = 40
const TOKEN_NAME_RE = /^--[a-z][a-z0-9-]{0,39}$/
const UNSAFE_VALUE_RE = /[{};<>]|javascript:|vbscript:|expression\s*\(|@import|<\/style/i

export function normalizeTokenName(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/^--+/, '').replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  const name = `--${cleaned}`
  if (!TOKEN_NAME_RE.test(name)) throw new Error('Token name must start with a letter and use only letters, numbers, and hyphens.')
  return name
}

export function validateTokenValue(raw: string): string {
  const value = raw.trim()
  if (!value || value.length > 160) throw new Error('Token value must be 1–160 characters.')
  if (UNSAFE_VALUE_RE.test(value)) throw new Error('Token value contains unsafe CSS characters.')
  return value
}

export function validateToken(input: { name: string; label?: string; kind: TokenKind; value: string }): DesignToken {
  const name = normalizeTokenName(input.name)
  const value = validateTokenValue(input.value)
  const kind: TokenKind = ['color', 'font', 'size'].includes(input.kind) ? input.kind : 'size'
  const label = (input.label || name.slice(2).replace(/-/g, ' ')).trim().slice(0, 48) || name.slice(2)
  return { name, label, kind, value }
}

export function sanitizeTokens(raw: unknown): DesignToken[] {
  if (!Array.isArray(raw)) return DEFAULT_TOKENS.map(t => ({ ...t }))
  const result: DesignToken[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object' || result.length >= MAX_TOKENS) continue
    const rec = item as Record<string, unknown>
    try {
      const token = validateToken({
        name: String(rec.name || ''),
        label: typeof rec.label === 'string' ? rec.label : undefined,
        kind: rec.kind as TokenKind,
        value: String(rec.value || ''),
      })
      if (!seen.has(token.name)) {
        seen.add(token.name)
        result.push(token)
      }
    } catch {
      // Skip malformed entries rather than blocking project load.
    }
  }
  return result
}

export function buildTokensCss(tokens: DesignToken[]): string {
  if (!tokens.length) return ''
  const declarations = tokens.map(t => `${t.name}:${t.value};`).join('')
  return `:root{${declarations}}`
}

export class DesignTokenManager {
  private tokens: DesignToken[] = DEFAULT_TOKENS.map(t => ({ ...t }))
  private editor: Editor

  constructor(editor: Editor) {
    this.editor = editor
    editor.on('project:get', ({ project }: { project: Record<string, unknown> }) => {
      project.vibeTokens = this.tokens.map(t => ({ ...t }))
    })
    editor.on('project:load', ({ project }: { project: Record<string, unknown> }) => {
      this.tokens = sanitizeTokens(project.vibeTokens)
      this.syncToCanvas()
    })
    editor.on('canvas:frame:load:body page:select', () => this.syncToCanvas())
  }

  list(): DesignToken[] {
    return this.tokens.map(t => ({ ...t }))
  }

  upsert(input: { name: string; label?: string; kind: TokenKind; value: string }): DesignToken {
    const token = validateToken(input)
    const idx = this.tokens.findIndex(t => t.name === token.name)
    if (idx >= 0) {
      this.tokens[idx] = token
    } else {
      if (this.tokens.length >= MAX_TOKENS) throw new Error(`You can define up to ${MAX_TOKENS} design tokens per project.`)
      this.tokens.push(token)
    }
    this.syncToCanvas()
    return token
  }

  remove(name: string): boolean {
    const before = this.tokens.length
    this.tokens = this.tokens.filter(t => t.name !== name)
    if (this.tokens.length === before) return false
    this.syncToCanvas()
    return true
  }

  toCss(): string {
    return buildTokensCss(this.tokens)
  }

  syncToCanvas(): void {
    const doc = this.editor.Canvas?.getDocument?.()
    if (!doc?.head) return
    let tag = doc.getElementById('vibe-tokens') as HTMLStyleElement | null
    const css = this.toCss()
    if (!css) {
      if (tag) tag.textContent = ''
      return
    }
    if (!tag) {
      tag = doc.createElement('style')
      tag.id = 'vibe-tokens'
      doc.head.prepend(tag)
    }
    tag.textContent = css
  }
}
