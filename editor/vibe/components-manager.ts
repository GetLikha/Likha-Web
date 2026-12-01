/**
 * @fileoverview Reusable component (GrapesJS symbol) listing, renaming,
 * instance detachment (unlinking), and safe definition deletion.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Component, Editor } from 'grapesjs'

export interface UserComponentInfo {
  symbol: Component
  name: string
  instanceCount: number
}

export function listUserComponents(editor: Editor): UserComponentInfo[] {
  return editor.Components.getSymbols()
    .filter(symbol => !symbol.get('vibeSharedRole'))
    .map(symbol => {
      const info = editor.Components.getSymbolInfo(symbol)
      return {
        symbol,
        name: String(symbol.get('name') || symbol.getName() || 'Component'),
        instanceCount: info.instances.length,
      }
    })
}

export function renameComponent(symbol: Component, rawName: string): string {
  const name = rawName.trim()
  if (!name || name.length > 80) throw new Error('Component name must be 1–80 characters.')
  symbol.set('name', name)
  return name
}

export function isDetachableInstance(editor: Editor, component: Component | undefined): boolean {
  if (!component) return false
  const info = editor.Components.getSymbolInfo(component)
  if (!info.isInstance) return false
  if (info.main?.get('vibeSharedRole')) return false
  return true
}

export function detachComponentInstance(editor: Editor, component = editor.getSelected()): boolean {
  if (!isDetachableInstance(editor, component) || !component) return false
  editor.Components.detachSymbol(component)
  return true
}

export function deleteUserComponent(editor: Editor, symbol: Component): void {
  if (symbol.get('vibeSharedRole')) throw new Error('Shared site header and footer cannot be deleted here.')
  const info = editor.Components.getSymbolInfo(symbol)
  // Detach existing instances so user content on pages is preserved rather than erased.
  for (const instance of [...info.instances]) {
    editor.Components.detachSymbol(instance)
  }
  const symbolsColl = (editor.Components as unknown as { symbols?: { remove?: (s: Component) => void } }).symbols
  if (symbolsColl?.remove) symbolsColl.remove(symbol)
  else symbol.remove()
}
