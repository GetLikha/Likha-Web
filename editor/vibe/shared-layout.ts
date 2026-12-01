/**
 * @fileoverview Site-wide shared header and footer symbol synchronization
 * across every regular and CMS-generated page in a project.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Component, Editor } from 'grapesjs'
import { sections } from './templates'
export type SharedRole = 'header' | 'footer'
export function sharedSymbol(editor: Editor, role: SharedRole): Component | undefined {
  return editor.Components.getSymbols().find(symbol => symbol.get('vibeSharedRole') === role)
}
export function syncSharedLayout(editor: Editor): boolean {
  let changed = false
  for (const role of ['header', 'footer'] as const) {
    const symbol = sharedSymbol(editor, role)
    if (!symbol) continue
    for (const page of editor.Pages.getAll()) {
      const root = page.getMainComponent()
      const exists = root.components().find((component: Component) => editor.Components.getSymbolInfo(component).main === symbol)
      if (exists) {
        const at = role === 'header' ? 0 : root.components().length
        if ((role === 'header' && exists.index() !== 0) || (role === 'footer' && exists.index() !== root.components().length - 1)) { exists.move(root, { at }); changed = true }
      } else {
        const instance = editor.Components.addSymbol(symbol)!
        instance.set({ removable: false, draggable: false, copyable: false, name: `Site ${role}` })
        root.append(instance, role === 'header' ? { at: 0 } : {})
        changed = true
      }
    }
  }
  return changed
}
export function ensureSharedLayout(editor: Editor): boolean {
  const root = editor.Pages.getAll()[0]?.getMainComponent()
  if (!root) return false
  let changed = false
  for (const role of ['header', 'footer'] as const) {
    if (sharedSymbol(editor, role)) continue
    const existing = root.components().find((component: Component) => role === 'header' ? ['nav', 'header'].includes(String(component.get('tagName') || '')) : component.get('tagName') === 'footer')
    const source = existing ?? root.append(sections.find(section => section.id === (role === 'header' ? 'navigation' : 'footer'))!.content, role === 'header' ? { at: 0 } : {})[0]
    const symbol = editor.Components.addSymbol(source)!
    symbol.set({ vibeSharedRole: role, name: `Site ${role}` })
    source.set({ removable: false, draggable: false, copyable: false, name: `Site ${role}` })
    changed = true
  }
  return syncSharedLayout(editor) || changed
}
export function selectShared(editor: Editor, role: SharedRole) {
  const symbol = sharedSymbol(editor, role)
  const instance = editor.getWrapper()?.components().find((component: Component) => editor.Components.getSymbolInfo(component).main === symbol)
  if (instance) editor.select(instance)
}
