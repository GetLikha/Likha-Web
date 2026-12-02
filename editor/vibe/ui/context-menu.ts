// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Component, Editor } from 'grapesjs'

export interface ContextMenuCallbacks {
  onCreateComponent?: (component: Component) => void
  onUseAi?: (anchor?: { x: number; y: number }) => void
  onNotify?: (message: string) => void
}

function stripIds(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripIds)
  if (!node || typeof node !== 'object') return node
  const copy: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === 'attributes' && value && typeof value === 'object') {
      const attrs = { ...(value as Record<string, unknown>) }
      delete attrs.id
      copy[key] = attrs
    } else {
      copy[key] = stripIds(value)
    }
  }
  return copy
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  const el = target as HTMLElement
  const tag = (el.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  if (el.isContentEditable) return true
  if (typeof el.closest === 'function' && el.closest('[contenteditable="true"]')) return true
  return false
}

function clonePlainComponent(component: Component): Record<string, unknown> {
  return stripIds(JSON.parse(JSON.stringify(component))) as Record<string, unknown>
}

export class ComponentClipboard {
  private payload: Record<string, unknown> | undefined

  hasContent(): boolean {
    return Boolean(this.payload)
  }

  copy(editor: Editor, component = editor.getSelected()): boolean {
    if (!component || component === editor.getWrapper() || component.get('copyable') === false) return false
    this.payload = clonePlainComponent(component)
    return true
  }

  cut(editor: Editor, component = editor.getSelected()): boolean {
    if (!component || component === editor.getWrapper() || component.get('removable') === false || component.get('copyable') === false) return false
    if (!this.copy(editor, component)) return false
    component.remove()
    return true
  }

  paste(editor: Editor, target = editor.getSelected()): Component | undefined {
    if (!this.payload) return undefined
    const clone = structuredClone(this.payload)
    const wrapper = editor.getWrapper()
    if (!wrapper) return undefined
    let parent: Component = wrapper
    let at: number | undefined
    if (target && target !== wrapper) {
      if (editor.Components.canMove(target, clone).result && target.get('droppable') !== false) {
        parent = target
      } else if (target.parent()) {
        parent = target.parent()!
        at = target.index() + 1
      }
    } else {
      const footer = wrapper.components().find((c: Component) => editor.Components.getSymbolInfo(c).main?.get('vibeSharedRole') === 'footer')
      if (footer) at = footer.index()
    }
    const added = parent.append(clone, at !== undefined ? { at } : {})
    if (added[0]) {
      editor.select(added[0])
      return added[0]
    }
    return undefined
  }
}

export function wrapInContainer(editor: Editor, component = editor.getSelected()): Component | undefined {
  const wrapper = editor.getWrapper()
  if (!component || component === wrapper || component.get('removable') === false || component.get('draggable') === false) return undefined
  const parent = component.parent()
  if (!parent) return undefined
  const index = component.index()
  const [container] = parent.append({ tagName: 'div', classes: ['wrap'], components: [] }, { at: index })
  if (!container) return undefined
  component.move(container, { at: 0 })
  editor.select(container)
  return container
}

export function duplicateSelected(editor: Editor, component = editor.getSelected()): Component | undefined {
  const wrapper = editor.getWrapper()
  if (!component || component === wrapper || component.get('copyable') === false) return undefined
  const parent = component.parent()
  if (!parent) return undefined
  const clone = clonePlainComponent(component)
  const [added] = parent.append(clone, { at: component.index() + 1 })
  if (added) editor.select(added)
  return added
}

export function deleteSelected(editor: Editor, component = editor.getSelected()): boolean {
  const wrapper = editor.getWrapper()
  if (!component || component === wrapper || component.get('removable') === false) return false
  const parent = component.parent()
  component.remove()
  if (parent && parent !== wrapper) editor.select(parent)
  else editor.select(undefined)
  return true
}

export function selectParent(editor: Editor): Component | undefined {
  const selected = editor.getSelected()
  const parent = selected?.parent()
  if (parent) {
    editor.select(parent)
    return parent
  }
  return undefined
}

export interface ContextMenuItem {
  id: string
  label: string
  shortcut?: string
  danger?: boolean
  disabled?: boolean
  run: () => void
}

export function buildMenuItems(
  editor: Editor,
  clipboard: ComponentClipboard,
  callbacks: ContextMenuCallbacks = {},
  anchor?: { x: number; y: number },
): ContextMenuItem[] {
  const selected = editor.getSelected()
  const wrapper = editor.getWrapper()
  const editable = Boolean(selected && selected !== wrapper)
  const copyable = editable && selected?.get('copyable') !== false
  const removable = editable && selected?.get('removable') !== false
  const draggable = editable && selected?.get('draggable') !== false
  const parent = selected?.parent()
  const canUp = Boolean(draggable && parent && selected!.index() > 0)
  const canDown = Boolean(draggable && parent && selected!.index() < parent.components().length - 1)
  const isSymbol = Boolean(selected && editor.Components.getSymbolInfo(selected).isSymbol)

  const items: ContextMenuItem[] = []
  if (callbacks.onUseAi) {
    items.push({ id: 'use-ai', label: 'Use AI…', shortcut: 'Ctrl+Shift+I', run: () => { callbacks.onUseAi?.(anchor) } })
  }
  items.push(
    { id: 'copy', label: 'Copy', shortcut: 'Ctrl+C', disabled: !copyable, run: () => { if (clipboard.copy(editor, selected)) callbacks.onNotify?.('Element copied.') } },
    { id: 'cut', label: 'Cut', shortcut: 'Ctrl+X', disabled: !(copyable && removable), run: () => { if (clipboard.cut(editor, selected)) callbacks.onNotify?.('Element cut.') } },
    { id: 'paste', label: 'Paste', shortcut: 'Ctrl+V', disabled: !clipboard.hasContent(), run: () => { clipboard.paste(editor, selected) } },
    { id: 'duplicate', label: 'Duplicate', shortcut: 'Ctrl+D', disabled: !copyable, run: () => { duplicateSelected(editor, selected) } },
    { id: 'wrap', label: 'Wrap in container', disabled: !(draggable && removable), run: () => { wrapInContainer(editor, selected) } },
    { id: 'move-up', label: 'Move up', disabled: !canUp, run: () => { if (selected && parent && selected.index() > 0) selected.move(parent, { at: selected.index() - 1 }) } },
    { id: 'move-down', label: 'Move down', disabled: !canDown, run: () => { if (selected && parent && selected.index() < parent.components().length - 1) selected.move(parent, { at: selected.index() + 2 }) } },
    { id: 'select-parent', label: 'Select parent', shortcut: 'Esc', disabled: !parent, run: () => { selectParent(editor) } },
    { id: 'create-component', label: 'Create component', disabled: !editable || isSymbol || !callbacks.onCreateComponent, run: () => { if (selected) callbacks.onCreateComponent?.(selected) } },
    { id: 'delete', label: 'Delete', shortcut: 'Del', danger: true, disabled: !removable, run: () => { deleteSelected(editor, selected) } },
  )
  return items
}

export function attachContextMenuAndShortcuts(editor: Editor, callbacks: ContextMenuCallbacks = {}) {
  const clipboard = new ComponentClipboard()
  const menu = document.createElement('div')
  menu.className = 'vibe-context-menu'
  menu.setAttribute('role', 'menu')
  menu.setAttribute('aria-label', 'Element actions')
  menu.hidden = true
  document.body.append(menu)

  const close = () => {
    if (menu.hidden) return
    menu.hidden = true
    menu.replaceChildren()
  }

  const openAt = (clientX: number, clientY: number) => {
    const safeX = Number.isFinite(clientX) ? clientX : 24
    const safeY = Number.isFinite(clientY) ? clientY : 24
    const items = buildMenuItems(editor, clipboard, callbacks, { x: safeX, y: safeY })
    menu.replaceChildren()
    items.forEach(item => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.setAttribute('role', 'menuitem')
      btn.className = item.danger ? 'vibe-context-item danger' : 'vibe-context-item'
      btn.disabled = Boolean(item.disabled)
      const label = document.createElement('span')
      label.textContent = item.label
      btn.append(label)
      if (item.shortcut) {
        const kbd = document.createElement('kbd')
        kbd.textContent = item.shortcut
        btn.append(kbd)
      }
      btn.addEventListener('click', () => {
        close()
        item.run()
      })
      menu.append(btn)
    })
    menu.hidden = false
    const width = menu.offsetWidth || 210
    const height = menu.offsetHeight || 300
    const left = Math.max(8, Math.min(clientX, window.innerWidth - width - 8))
    const top = Math.max(8, Math.min(clientY, window.innerHeight - height - 8))
    menu.style.left = `${left}px`
    menu.style.top = `${top}px`
    const first = menu.querySelector<HTMLButtonElement>('button:not(:disabled)')
    first?.focus()
  }

  menu.addEventListener('keydown', event => {
    const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'Escape') { event.preventDefault(); close(); return }
    if (!buttons.length) return
    if (event.key === 'ArrowDown') { event.preventDefault(); buttons[(idx + 1) % buttons.length].focus() }
    else if (event.key === 'ArrowUp') { event.preventDefault(); buttons[(idx - 1 + buttons.length) % buttons.length].focus() }
    else if (event.key === 'Home') { event.preventDefault(); buttons[0].focus() }
    else if (event.key === 'End') { event.preventDefault(); buttons[buttons.length - 1].focus() }
  })

  const onKeyDown = (event: KeyboardEvent) => {
    if (isEditableTarget(event.target)) return
    const mod = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    if (event.key === 'Escape') {
      if (!menu.hidden) { event.preventDefault(); close(); return }
      if (document.querySelector('dialog[open]')) return
      if (selectParent(editor)) event.preventDefault()
      return
    }
    if (document.querySelector('dialog[open]')) return
    if (mod && event.shiftKey && key === 'i' && callbacks.onUseAi) {
      event.preventDefault()
      callbacks.onUseAi()
    } else if (mod && key === 'c') {
      if (clipboard.copy(editor)) { event.preventDefault(); callbacks.onNotify?.('Element copied.') }
    } else if (mod && key === 'x') {
      if (clipboard.cut(editor)) { event.preventDefault(); callbacks.onNotify?.('Element cut.') }
    } else if (mod && key === 'v') {
      if (clipboard.paste(editor)) event.preventDefault()
    } else if (mod && key === 'd') {
      if (duplicateSelected(editor)) event.preventDefault()
    } else if (mod && key === 'z' && !event.shiftKey) {
      if (editor.UndoManager.hasUndo()) { event.preventDefault(); editor.UndoManager.undo() }
    } else if ((mod && key === 'z' && event.shiftKey) || (mod && key === 'y')) {
      if (editor.UndoManager.hasRedo()) { event.preventDefault(); editor.UndoManager.redo() }
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && !mod) {
      if (deleteSelected(editor)) event.preventDefault()
    }
  }

  const onCanvasContextMenu = (event: MouseEvent) => {
    if (isEditableTarget(event.target)) return
    event.preventDefault()
    const frameEl = editor.Canvas.getFrameEl()
    const rect = frameEl?.getBoundingClientRect()
    const x = rect ? rect.left + event.clientX : event.clientX
    const y = rect ? rect.top + event.clientY : event.clientY
    openAt(x, y)
  }

  const onWindowPointerDown = (event: Event) => {
    if (!menu.hidden && !menu.contains(event.target as Node)) close()
  }

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('pointerdown', onWindowPointerDown)
  window.addEventListener('blur', close)

  let frameDoc: Document | undefined
  const bindFrame = () => {
    const doc = editor.Canvas.getDocument()
    if (!doc || frameDoc === doc) return
    frameDoc?.removeEventListener('keydown', onKeyDown)
    frameDoc?.removeEventListener('contextmenu', onCanvasContextMenu)
    frameDoc?.removeEventListener('pointerdown', close)
    doc.addEventListener('keydown', onKeyDown)
    doc.addEventListener('contextmenu', onCanvasContextMenu)
    doc.addEventListener('pointerdown', close)
    frameDoc = doc
  }
  const onPageSelect = () => { close(); requestAnimationFrame(bindFrame) }
  editor.on('canvas:frame:load:body', bindFrame)
  editor.on('page:select', onPageSelect)

  const dispose = () => {
    close()
    menu.remove()
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('pointerdown', onWindowPointerDown)
    window.removeEventListener('blur', close)
    frameDoc?.removeEventListener('keydown', onKeyDown)
    frameDoc?.removeEventListener('contextmenu', onCanvasContextMenu)
    frameDoc?.removeEventListener('pointerdown', close)
    editor.off('canvas:frame:load:body', bindFrame)
    editor.off('page:select', onPageSelect)
  }

  return { clipboard, openAt, close, dispose }
}
