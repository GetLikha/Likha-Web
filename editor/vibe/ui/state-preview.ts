// Silex Vibe / Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'

const SAFE_PROP_RE = /^[a-z][a-z0-9-]*$/i
const UNSAFE_CSS_VALUE_RE = /[{};<>]|javascript:|vbscript:|expression\s*\(|@import/i

export function formatStatePreviewCss(style: Record<string, unknown>): string {
  const declarations = Object.entries(style)
    .filter(([prop, val]) => SAFE_PROP_RE.test(prop) && typeof val === 'string' && val.trim() !== '' && !UNSAFE_CSS_VALUE_RE.test(val))
    .map(([prop, val]) => `${prop}: ${(val as string).trim()} !important;`)
    .join(' ')
  return declarations ? `[data-vibe-state-preview="1"] { ${declarations} }` : ''
}

/**
 * Mirrors the active pseudo-state (:hover, :focus, :active, :focus-visible)
 * onto the selected canvas element via an iframe-only <style> tag so users can
 * design interactive states visually without mutating project data or exports.
 */
export function syncStatePreview(editor: Editor | undefined): void {
  if (!editor) return
  const doc = editor.Canvas.getDocument()
  if (!doc?.head) return
  let tag = doc.getElementById('vibe-state-preview') as HTMLStyleElement | null
  const activeState = editor.Selectors.getState()
  const selected = editor.getSelected()
  const rule = activeState && selected ? editor.StyleManager.getSelected() : undefined
  const style = rule && 'getStyle' in rule ? (rule.getStyle() as Record<string, unknown>) : undefined
  const el = selected?.getEl()
  doc.querySelectorAll('[data-vibe-state-preview]').forEach(node => node.removeAttribute('data-vibe-state-preview'))
  const css = activeState && el && style ? formatStatePreviewCss(style) : ''
  if (!css || !el) {
    if (tag) tag.textContent = ''
    return
  }
  el.setAttribute('data-vibe-state-preview', '1')
  if (!tag) {
    tag = doc.createElement('style')
    tag.id = 'vibe-state-preview'
    doc.head.append(tag)
  }
  tag.textContent = css
}
