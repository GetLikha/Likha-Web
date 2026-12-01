// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import { BODY_CANVAS_CLASS, BODY_TAG_SELECTOR_RE } from '~/editor/grapesjs/body-remap'

export const MAX_CUSTOM_CSS_BYTES = 32 * 1024
const UNSAFE_CSS_RE = /<\/style|@import|javascript:|vbscript:|expression\s*\(|behavior\s*:|-moz-binding\s*:|url\(\s*['"]?\s*(?:javascript|vbscript|data:text\/html)/i

export function validateCustomCss(raw: string): string {
  const css = raw.trim()
  if (new Blob([css]).size > MAX_CUSTOM_CSS_BYTES) {
    throw new Error('Custom CSS cannot exceed 32 KiB.')
  }
  if (UNSAFE_CSS_RE.test(css)) {
    throw new Error('Custom CSS cannot contain </style>, @import, javascript:, or expression().')
  }
  return css
}

export class CustomCssManager {
  private css = ''
  private editor: Editor

  constructor(editor: Editor) {
    this.editor = editor
    editor.on('project:get', ({ project }: { project: Record<string, unknown> }) => {
      if (this.css) project.vibeCustomCss = this.css
      else delete project.vibeCustomCss
    })
    editor.on('project:load', ({ project }: { project: Record<string, unknown> }) => {
      if (typeof project.vibeCustomCss === 'string') {
        try { this.css = validateCustomCss(project.vibeCustomCss) } catch { this.css = '' }
      } else {
        this.css = ''
      }
      this.syncToCanvas()
    })
    editor.on('canvas:frame:load:body page:select', () => this.syncToCanvas())
  }

  get(): string {
    return this.css
  }

  set(raw: string): string {
    this.css = validateCustomCss(raw)
    this.syncToCanvas()
    return this.css
  }

  syncToCanvas(): void {
    const doc = this.editor.Canvas?.getDocument?.()
    if (!doc?.head) return
    let tag = doc.getElementById('vibe-custom-css') as HTMLStyleElement | null
    if (!this.css) {
      if (tag) tag.textContent = ''
      return
    }
    if (!tag) {
      tag = doc.createElement('style')
      tag.id = 'vibe-custom-css'
      doc.head.append(tag)
    }
    tag.textContent = this.css.replace(BODY_TAG_SELECTOR_RE, `$1.${BODY_CANVAS_CLASS}`)
  }
}
