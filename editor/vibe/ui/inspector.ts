// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Editor, Sector } from 'grapesjs'

/** Organize the existing controls; never convert or rewrite project CSS. */
export interface InspectorOptions {
  onPickBackgroundImage?: (apply: (src: string) => void) => void
}

export function isSafeCssBackgroundImage(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || trimmed === 'none') return true
  if (/(?:javascript|vbscript|expression\s*\(|@import|<|>)/i.test(trimmed)) return false
  return true
}

export function configureInspector(editor: Editor, options: InspectorOptions = {}) {
  const styles = editor.StyleManager
  styles.getSector('dimension')?.set('name', 'Size')
  if (!styles.getSector('spacing')) styles.addSector('spacing', { name: 'Spacing', open: true, properties: [] }, { at: styles.getSectors().indexOf(styles.getSector('general')!) + 1 })
  const move = (from: string, to: string, name: string) => {
    const property = styles.getProperty(from, name)
    if (!property) return
    const definition = property.toJSON()
    styles.removeProperty(from, name)
    if (styles.getProperty(to, name)) styles.removeProperty(to, name)
    styles.addProperty(to, definition)
  }
  for (const name of ['margin', 'padding']) move('dimension', 'spacing', name)
  for (const name of ['position', 'container-type', 'top', 'right', 'bottom', 'left', 'overflow', 'z-index', 'pointer-events']) move('general', 'position', name)
  const display = styles.getProperty('general', 'display')
  if (display) {
    const optionsList = [...(display.get('options') || [])]
    for (const id of ['grid', 'inline-grid']) if (!optionsList.some(option => (typeof option === 'string' ? option : option.id) === id)) optionsList.push({ id, name: id })
    display.set('options', optionsList)
  }

  // Replace upstream css-props's asset-modal-only background-image button with a
  // working input (for CSS gradients or url(...)) plus a Vibe library picker.
  styles.addType('vibe-bg-image', {
    create({ change }) {
      const wrap = document.createElement('div')
      wrap.className = 'vibe-bg-image-control'
      const input = document.createElement('input')
      input.type = 'text'
      input.placeholder = 'linear-gradient(…) or url(…)'
      input.setAttribute('aria-label', 'Background image or gradient')
      input.addEventListener('change', () => {
        const val = input.value.trim()
        if (!isSafeCssBackgroundImage(val)) { input.value = ''; return }
        change({ value: val })
      })
      const row = document.createElement('div')
      row.className = 'vibe-bg-image-actions'
      const pick = document.createElement('button')
      pick.type = 'button'
      pick.textContent = 'Pick image'
      pick.addEventListener('click', () => {
        options.onPickBackgroundImage?.(src => {
          const next = `url("${src}")`
          input.value = next
          change({ value: next })
        })
      })
      const clear = document.createElement('button')
      clear.type = 'button'
      clear.textContent = 'Clear'
      clear.addEventListener('click', () => {
        input.value = ''
        change({ value: '' })
      })
      row.append(pick, clear)
      wrap.append(input, row)
      return wrap
    },
    emit({ props }, updateStyle) {
      const val = typeof props?.value === 'string' ? props.value : ''
      updateStyle(val, { partial: false })
    },
    update({ value, el }) {
      const input = el.querySelector<HTMLInputElement>('input')
      if (input) input.value = value && value !== 'none' ? String(value) : ''
    },
  })
  if (styles.getProperty('decorations', 'background-image')) {
    styles.removeProperty('decorations', 'background-image')
  }
  styles.addProperty('decorations', {
    name: 'Background image',
    property: 'background-image',
    type: 'vibe-bg-image',
    default: '',
    full: true,
  }, { at: 1 })
}

export function bindInspectorTabs(root: HTMLElement) {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-inspector-tab]'))
  const select = (tab: HTMLButtonElement) => {
    tabs.forEach(button => {
      const active = button === tab
      button.setAttribute('aria-selected', String(active))
      button.tabIndex = active ? 0 : -1
    })
    root.querySelectorAll<HTMLElement>('[data-inspector-pane]').forEach(pane => { pane.hidden = pane.dataset.inspectorPane !== tab.dataset.inspectorTab })
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab))
    tab.addEventListener('keydown', event => {
      const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : undefined
      if (next === undefined) return
      event.preventDefault(); select(tabs[next]); tabs[next].focus()
    })
  })
}

const selectorPart = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, character => `\\${character.codePointAt(0)!.toString(16)} `)
export function bindPropertySearch(editor: Editor, input: HTMLInputElement, root: HTMLElement, status: HTMLElement) {
  const originalOpen = new Map<Sector, boolean>()
  const originalHidden = new Map<HTMLElement, HTMLElement['hidden']>()
  const restoreHidden = () => { originalHidden.forEach((hidden, node) => { node.hidden = hidden }); originalHidden.clear() }
  const hide = (node: HTMLElement | null, hidden: boolean) => {
    if (!node) return
    originalHidden.set(node, node.hidden)
    node.hidden = node.hidden || hidden
  }
  const apply = () => {
    restoreHidden()
    const query = input.value.trim().toLowerCase()
    if (!query) {
      originalOpen.forEach((open, sector) => sector.setOpen(open)); originalOpen.clear()
      status.textContent = ''; status.hidden = true
      return
    }
    let count = 0
    const guided = document.body.dataset.mode === 'guided' || document.body.dataset.mode === 'simple'
    editor.StyleManager.getSectors().forEach((sector: { getId: () => string; getName: () => string; isOpen: () => boolean; setOpen: (o: boolean) => void; isVisible: () => boolean; getProperties: () => Array<{ getId: () => string; getName: () => string; get: (k: string) => unknown }> }) => {
      if (!originalOpen.has(sector as never)) originalOpen.set(sector as never, sector.isOpen())
      const sectorId = sector.getId()
      const advanced = guided && ['position', 'extra'].includes(sectorId)
      const sectorMatch = `${sector.getName()} ${sectorId}`.toLowerCase().includes(query)
      const matches = sector.getProperties().map(property => {
        const match = !advanced && sector.isVisible() && property.get('visible') !== false && (sectorMatch || `${property.getName()} ${property.getId()}`.toLowerCase().includes(query))
        if (match) count++
        return { id: property.getId(), match }
      })
      const any = matches.some(property => property.match)
      if (any) sector.setOpen(true)
      const sectorNode = root.querySelector<HTMLElement>(`.gjs-sm-sector__${selectorPart(sectorId)}`)
      hide(sectorNode, !any)
      matches.forEach(property => hide(sectorNode?.querySelector<HTMLElement>(`.gjs-sm-property__${selectorPart(property.id)}`) || null, !property.match))
    })
    status.hidden = false
    status.textContent = count ? `${count} matching ${count === 1 ? 'property' : 'properties'}` : guided ? 'No matches. Advanced mode offers more properties.' : 'No matching properties.'
  }
  input.addEventListener('input', apply)
  const refresh = () => { if (input.value.trim()) apply() }
  editor.on('component:selected', refresh)
  return { refresh, dispose: () => { restoreHidden(); originalOpen.clear(); editor.off('component:selected', refresh); input.removeEventListener('input', apply) } }
}

export function bindRailKeyboard(rail: HTMLElement) {
  rail.addEventListener('keydown', event => {
    const buttons = Array.from(rail.querySelectorAll<HTMLButtonElement>('[data-tab]'))
    const index = buttons.indexOf(event.target as HTMLButtonElement)
    if (index < 0) return
    const next = event.key === 'ArrowDown' ? (index + 1) % buttons.length : event.key === 'ArrowUp' ? (index + buttons.length - 1) % buttons.length : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : undefined
    if (next === undefined) return
    event.preventDefault(); buttons[next].focus()
  })
}
