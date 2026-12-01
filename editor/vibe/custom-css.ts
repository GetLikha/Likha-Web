/**
 * @fileoverview Project-level custom CSS manager (`vibeCustomCss`).
 *
 * Validates user-authored CSS against the shared {@link UNSAFE_CSS_RE} policy
 * and syncs it into a dedicated `<style id="vibe-custom-css">` element inside
 * the GrapesJS canvas iframe (with `body` selectors remapped to the canvas wrapper).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import { BODY_CANVAS_CLASS, BODY_TAG_SELECTOR_RE } from '~/editor/grapesjs/body-remap'
import { MAX_CUSTOM_CSS_BYTES, UNSAFE_CSS_RE, utf8ByteLength } from './shared/security'

export { MAX_CUSTOM_CSS_BYTES }

/** Validates project-level custom CSS size (<= 32 KiB) and rejects unsafe directives. */
export function validateCustomCss(raw: string): string {
  const css = raw.trim()
  if (utf8ByteLength(css) > MAX_CUSTOM_CSS_BYTES) {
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
