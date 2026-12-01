import type { Component, Editor } from 'grapesjs'
import type { DesignToken } from '../design-tokens'
import { getElementInteraction, setElementInteraction } from '../interactions'

export type EditorMode = 'simple' | 'guided' | 'advanced'

export const MODE_STORAGE_KEY = 'likha-editor-mode'

const VALID_MODES = new Set<EditorMode>(['simple', 'guided', 'advanced'])

export function parseEditorMode(value: string | null | undefined): EditorMode {
  return value && VALID_MODES.has(value as EditorMode) ? (value as EditorMode) : 'simple'
}

export function readSavedMode(storage?: Pick<Storage, 'getItem'>): EditorMode {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    return parseEditorMode(store?.getItem(MODE_STORAGE_KEY))
  } catch {
    return 'simple'
  }
}

export function saveEditorMode(mode: EditorMode, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    store?.setItem(MODE_STORAGE_KEY, mode)
  } catch {
    // Ignore storage errors in private browsing or restricted contexts.
  }
}

export const SIMPLE_RAIL_LABELS: Record<string, string> = {
  blocks: 'Elements',
  layers: 'Position',
  pages: 'Pages',
  components: 'Saved',
  cms: 'Lists',
  assets: 'Uploads',
  site: 'Brand',
}

export const STANDARD_RAIL_LABELS: Record<string, string> = {
  blocks: 'Add',
  layers: 'Layers',
  pages: 'Pages',
  components: 'Reuse',
  cms: 'CMS',
  assets: 'Assets',
  site: 'Site',
}

export const SIMPLE_FONT_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Default font', value: '' },
  { label: 'Clean Sans (Inter)', value: 'Inter, system-ui, sans-serif' },
  { label: 'Modern Geometric', value: '"Plus Jakarta Sans", Inter, system-ui, sans-serif' },
  { label: 'Classic Serif', value: 'Georgia, Cambria, "Times New Roman", serif' },
  { label: 'Editorial Serif', value: '"Playfair Display", Georgia, serif' },
  { label: 'Monospace', value: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
]

export const SIMPLE_RADIUS_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Corners: Auto', value: '' },
  { label: 'Sharp (0px)', value: '0px' },
  { label: 'Soft (8px)', value: '8px' },
  { label: 'Rounded (16px)', value: '16px' },
  { label: 'Extra round (24px)', value: '24px' },
  { label: 'Pill', value: '9999px' },
]

export const SIMPLE_PADDING_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Spacing: Auto', value: '' },
  { label: 'None (0)', value: '0px' },
  { label: 'Tight (8px)', value: '8px' },
  { label: 'Cozy (16px)', value: '16px' },
  { label: 'Airy (28px)', value: '28px' },
  { label: 'Spacious (48px)', value: '48px' },
]

export interface SimpleAnimationPreset {
  id: string
  label: string
  hover?: string
  entrance?: string
  motion?: string
}

export const SIMPLE_ANIMATION_PRESETS: SimpleAnimationPreset[] = [
  { id: '', label: 'Animate: None' },
  { id: 'hover-lift', label: 'Lift on hover', hover: 'likha-hover-lift' },
  { id: 'hover-grow', label: 'Grow on hover', hover: 'likha-hover-grow' },
  { id: 'hover-glow', label: 'Soft glow', hover: 'likha-hover-glow' },
  { id: 'fade-in', label: 'Fade in', entrance: 'likha-anim-fade' },
  { id: 'slide-up', label: 'Slide up', entrance: 'likha-anim-slide-up' },
  { id: 'scroll-reveal', label: 'Reveal on scroll', entrance: 'likha-motion-scroll-reveal' },
  { id: 'typewriter', label: 'Typewriter text', entrance: 'likha-motion-typewriter' },
  { id: 'tilt-3d', label: '3D Tilt (Mouse + Gyro)', motion: 'likha-motion-tilt' },
  { id: 'magnetic', label: 'Magnetic pull', motion: 'likha-motion-magnetic' },
  { id: 'spotlight', label: 'Spotlight glow', motion: 'likha-motion-spotlight' },
]

export interface SimpleModeHost {
  editor: Editor
  toolbar: HTMLElement
  getTokens: () => DesignToken[]
  onChanged: () => void
  onOpenPanel: (tab: string) => void
  onOpenInspector: (tab?: 'style' | 'settings') => void
  onDuplicate: () => void
  onDelete: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  onEditLink?: () => void
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function parsePx(value: string | undefined, fallback = 16): number {
  if (!value) return fallback
  const match = value.trim().match(/^(\d+(?:\.\d+)?)px$/i)
  if (!match) return fallback
  return Math.round(Number(match[1]))
}

function normalizeHex(value: string | undefined, fallback: string): string {
  if (!value) return fallback
  const trimmed = value.trim()
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  const rgb = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
  if (rgb) {
    const hex = [rgb[1], rgb[2], rgb[3]].map(n => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0')).join('')
    return `#${hex}`
  }
  return fallback
}

function getEffectiveStyle(component: Component, prop: string): string {
  const own = component.getStyle()?.[prop]
  if (typeof own === 'string' && own.trim()) return own.trim()
  const domEl = component.getEl()
  if (domEl && domEl.ownerDocument?.defaultView) {
    try {
      const computed = domEl.ownerDocument.defaultView.getComputedStyle(domEl).getPropertyValue(prop)
      if (computed) return computed.trim()
    } catch {
      // Ignore cross-frame or detached DOM errors.
    }
  }
  return ''
}

function friendlyElementLabel(component: Component): string {
  const customName = component.getName?.()
  if (customName && customName.toLowerCase() !== 'box' && customName.toLowerCase() !== 'text') return customName
  const tag = (component.get('tagName') || '').toLowerCase()
  const map: Record<string, string> = {
    h1: 'Headline',
    h2: 'Heading',
    h3: 'Subheading',
    p: 'Text',
    a: 'Link / Button',
    button: 'Button',
    img: 'Image',
    section: 'Section',
    header: 'Header',
    footer: 'Footer',
    nav: 'Navigation',
    form: 'Form',
    iframe: 'Embed',
    div: 'Block',
  }
  return map[tag] || customName || 'Element'
}

function detectAnimationPreset(component: Component): string {
  const current = getElementInteraction(component)
  const found = SIMPLE_ANIMATION_PRESETS.find(preset =>
    (preset.hover || '') === (current.hover || '')
    && (preset.entrance || '') === (current.entrance || '')
    && (preset.motion || '') === (current.motion || ''),
  )
  return found ? found.id : ''
}

export function applyRailLabelsForMode(mode: EditorMode, root: Document | HTMLElement = document): void {
  const labels = mode === 'simple' ? SIMPLE_RAIL_LABELS : STANDARD_RAIL_LABELS
  root.querySelectorAll<HTMLButtonElement>('.tool-rail [data-tab]').forEach(button => {
    const tab = button.dataset.tab
    const labelNode = button.querySelector<HTMLElement>('.rail-label')
    if (tab && labelNode && labels[tab]) labelNode.textContent = labels[tab]
  })
}

export function createSimpleModeController(host: SimpleModeHost) {
  let active = false

  const applyStyle = (component: Component, prop: string, value: string) => {
    if (!value) component.removeStyle(prop)
    else component.addStyle({ [prop]: value })
    host.onChanged()
  }

  const buildColorControl = (opts: {
    label: string
    ariaLabel: string
    badgeText?: string
    current: string
    fallbackHex: string
    allowClear?: boolean
    onChange: (value: string) => void
  }) => {
    const wrap = el('div', 'simple-color-group')
    const pickerLabel = el('label', 'simple-color-btn')
    pickerLabel.title = opts.label
    if (opts.badgeText) {
      const glyph = el('span', 'simple-color-glyph', opts.badgeText)
      pickerLabel.append(glyph)
    }
    const swatch = el('span', 'simple-color-swatch')
    swatch.style.background = opts.current || opts.fallbackHex
    const input = el('input', 'simple-color-input')
    input.type = 'color'
    input.setAttribute('aria-label', opts.ariaLabel)
    input.value = normalizeHex(opts.current, opts.fallbackHex)
    input.addEventListener('input', () => {
      swatch.style.background = input.value
      opts.onChange(input.value)
    })
    pickerLabel.append(swatch, input)
    wrap.append(pickerLabel)

    const colorTokens = host.getTokens().filter(t => t.kind === 'color').slice(0, 6)
    if (colorTokens.length > 0) {
      const tokenRow = el('div', 'simple-token-dots')
      tokenRow.setAttribute('aria-label', `${opts.label} brand colors`)
      colorTokens.forEach(token => {
        const dot = el('button', 'simple-token-dot')
        dot.type = 'button'
        dot.title = `${token.label} (${token.value})`
        dot.setAttribute('aria-label', `Use brand color ${token.label}`)
        dot.style.background = token.value
        dot.onclick = () => {
          swatch.style.background = token.value
          input.value = normalizeHex(token.value, opts.fallbackHex)
          opts.onChange(`var(${token.name})`)
        }
        tokenRow.append(dot)
      })
      wrap.append(tokenRow)
    }

    if (opts.allowClear && opts.current) {
      const clearBtn = el('button', 'simple-mini-clear', '×')
      clearBtn.type = 'button'
      clearBtn.title = `Clear ${opts.label.toLowerCase()}`
      clearBtn.setAttribute('aria-label', `Clear ${opts.label.toLowerCase()}`)
      clearBtn.onclick = () => {
        opts.onChange('')
        render()
      }
      wrap.append(clearBtn)
    }
    return wrap
  }

  const renderPageState = (wrapper: Component) => {
    const bar = host.toolbar
    const badge = el('span', 'simple-selection-pill', 'Page')
    const hint = el('span', 'simple-hint', 'Click any element to edit it, or customize this page:')

    const bgControl = buildColorControl({
      label: 'Page background',
      ariaLabel: 'Page background color',
      badgeText: 'BG',
      current: String(wrapper.getStyle()?.['background-color'] || ''),
      fallbackHex: '#ffffff',
      allowClear: true,
      onChange: value => applyStyle(wrapper, 'background-color', value),
    })

    const transitionSelect = el('select', 'simple-select')
    transitionSelect.setAttribute('aria-label', 'Page entrance effect')
    ;[
      { value: '', label: 'Page entrance: None' },
      { value: 'likha-anim-fade', label: 'Page entrance: Smooth fade' },
      { value: 'likha-anim-slide-up', label: 'Page entrance: Slide up' },
    ].forEach(item => {
      const opt = el('option', undefined, item.label)
      opt.value = item.value
      transitionSelect.append(opt)
    })
    const currentEntrance = getElementInteraction(wrapper).entrance
    transitionSelect.value = currentEntrance === 'likha-anim-fade' || currentEntrance === 'likha-anim-slide-up' ? currentEntrance : ''
    transitionSelect.onchange = () => {
      setElementInteraction(wrapper, { entrance: transitionSelect.value })
      host.onChanged()
    }

    const addBtn = el('button', 'simple-pill-btn', '+ Add elements')
    addBtn.type = 'button'
    addBtn.onclick = () => host.onOpenPanel('blocks')

    const brandBtn = el('button', 'simple-pill-btn', 'Brand & styles')
    brandBtn.type = 'button'
    brandBtn.onclick = () => host.onOpenPanel('site')

    bar.append(badge, hint, bgControl, transitionSelect, addBtn, brandBtn)
  }

  const renderElementState = (selected: Component) => {
    const bar = host.toolbar
    const tag = (selected.get('tagName') || '').toLowerCase()
    const isImage = selected.get('type') === 'image' || tag === 'img'
    const isLink = tag === 'a' || tag === 'button'

    const badge = el('span', 'simple-selection-pill', friendlyElementLabel(selected))
    bar.append(badge)

    if (isImage) {
      const replaceBtn = el('button', 'simple-pill-btn', 'Replace image')
      replaceBtn.type = 'button'
      replaceBtn.onclick = () => host.onOpenPanel('assets')
      const fitSelect = el('select', 'simple-select')
      fitSelect.setAttribute('aria-label', 'Image fit')
      ;[
        { label: 'Fit: Cover', value: 'cover' },
        { label: 'Fit: Contain', value: 'contain' },
        { label: 'Fit: Fill', value: 'fill' },
      ].forEach(optData => {
        const opt = el('option', undefined, optData.label)
        opt.value = optData.value
        fitSelect.append(opt)
      })
      fitSelect.value = String(selected.getStyle()?.['object-fit'] || 'cover')
      fitSelect.onchange = () => applyStyle(selected, 'object-fit', fitSelect.value)
      bar.append(replaceBtn, fitSelect)
    } else {
      // Font family
      const fontSelect = el('select', 'simple-select simple-font-select')
      fontSelect.setAttribute('aria-label', 'Font family')
      SIMPLE_FONT_OPTIONS.forEach(item => {
        const opt = el('option', undefined, item.label)
        opt.value = item.value
        fontSelect.append(opt)
      })
      const currentFont = String(selected.getStyle()?.['font-family'] || '')
      fontSelect.value = SIMPLE_FONT_OPTIONS.some(o => o.value === currentFont) ? currentFont : ''
      fontSelect.onchange = () => applyStyle(selected, 'font-family', fontSelect.value)

      // Font size stepper
      const sizeGroup = el('div', 'simple-stepper')
      const currentSize = parsePx(getEffectiveStyle(selected, 'font-size'), 16)
      const decBtn = el('button', 'simple-step-btn', '−')
      decBtn.type = 'button'
      decBtn.setAttribute('aria-label', 'Decrease font size')
      const sizeInput = el('input', 'simple-size-input')
      sizeInput.type = 'number'
      sizeInput.min = '10'
      sizeInput.max = '140'
      sizeInput.value = String(currentSize)
      sizeInput.setAttribute('aria-label', 'Font size in pixels')
      const incBtn = el('button', 'simple-step-btn', '+')
      incBtn.type = 'button'
      incBtn.setAttribute('aria-label', 'Increase font size')
      const commitSize = (next: number) => {
        const clamped = Math.max(10, Math.min(140, Math.round(next)))
        sizeInput.value = String(clamped)
        applyStyle(selected, 'font-size', `${clamped}px`)
      }
      decBtn.onclick = () => commitSize(Number(sizeInput.value || currentSize) - 2)
      incBtn.onclick = () => commitSize(Number(sizeInput.value || currentSize) + 2)
      sizeInput.onchange = () => commitSize(Number(sizeInput.value || currentSize))
      sizeGroup.append(decBtn, sizeInput, incBtn)

      // Text color
      const textColor = buildColorControl({
        label: 'Text color',
        ariaLabel: 'Text color',
        badgeText: 'A',
        current: String(selected.getStyle()?.color || getEffectiveStyle(selected, 'color')),
        fallbackHex: '#0a1113',
        onChange: value => applyStyle(selected, 'color', value),
      })

      // Bold / Italic / Underline
      const formatGroup = el('div', 'simple-toggle-group')
      const weight = getEffectiveStyle(selected, 'font-weight')
      const isBold = weight === 'bold' || Number(weight) >= 600
      const boldBtn = el('button', 'simple-icon-toggle', 'B')
      boldBtn.type = 'button'
      boldBtn.style.fontWeight = '700'
      boldBtn.title = 'Bold'
      boldBtn.setAttribute('aria-label', 'Bold')
      boldBtn.setAttribute('aria-pressed', String(isBold))
      boldBtn.onclick = () => {
        const next = boldBtn.getAttribute('aria-pressed') !== 'true'
        boldBtn.setAttribute('aria-pressed', String(next))
        applyStyle(selected, 'font-weight', next ? '700' : '400')
      }

      const isItalic = getEffectiveStyle(selected, 'font-style') === 'italic'
      const italicBtn = el('button', 'simple-icon-toggle', 'I')
      italicBtn.type = 'button'
      italicBtn.style.fontStyle = 'italic'
      italicBtn.title = 'Italic'
      italicBtn.setAttribute('aria-label', 'Italic')
      italicBtn.setAttribute('aria-pressed', String(isItalic))
      italicBtn.onclick = () => {
        const next = italicBtn.getAttribute('aria-pressed') !== 'true'
        italicBtn.setAttribute('aria-pressed', String(next))
        applyStyle(selected, 'font-style', next ? 'italic' : 'normal')
      }

      const isUnderlined = getEffectiveStyle(selected, 'text-decoration').includes('underline')
      const underlineBtn = el('button', 'simple-icon-toggle', 'U')
      underlineBtn.type = 'button'
      underlineBtn.style.textDecoration = 'underline'
      underlineBtn.title = 'Underline'
      underlineBtn.setAttribute('aria-label', 'Underline')
      underlineBtn.setAttribute('aria-pressed', String(isUnderlined))
      underlineBtn.onclick = () => {
        const next = underlineBtn.getAttribute('aria-pressed') !== 'true'
        underlineBtn.setAttribute('aria-pressed', String(next))
        applyStyle(selected, 'text-decoration', next ? 'underline' : 'none')
      }
      formatGroup.append(boldBtn, italicBtn, underlineBtn)

      // Alignment
      const alignGroup = el('div', 'simple-toggle-group')
      const currentAlign = getEffectiveStyle(selected, 'text-align') || 'left'
      ;([
        { value: 'left', glyph: '≡', label: 'Align left' },
        { value: 'center', glyph: '≣', label: 'Align center' },
        { value: 'right', glyph: '⫶', label: 'Align right' },
      ] as const).forEach(opt => {
        const btn = el('button', 'simple-icon-toggle', opt.glyph)
        btn.type = 'button'
        btn.title = opt.label
        btn.setAttribute('aria-label', opt.label)
        btn.setAttribute('aria-pressed', String(currentAlign === opt.value))
        btn.onclick = () => {
          alignGroup.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false'))
          btn.setAttribute('aria-pressed', 'true')
          applyStyle(selected, 'text-align', opt.value)
        }
        alignGroup.append(btn)
      })

      bar.append(fontSelect, sizeGroup, textColor, formatGroup, alignGroup)
    }

    // Fill / Background color
    const bgControl = buildColorControl({
      label: 'Background fill',
      ariaLabel: 'Background color',
      badgeText: 'Fill',
      current: String(selected.getStyle()?.['background-color'] || ''),
      fallbackHex: '#ffffff',
      allowClear: true,
      onChange: value => applyStyle(selected, 'background-color', value),
    })

    // Corners
    const radiusSelect = el('select', 'simple-select')
    radiusSelect.setAttribute('aria-label', 'Corner roundness')
    SIMPLE_RADIUS_OPTIONS.forEach(item => {
      const opt = el('option', undefined, item.label)
      opt.value = item.value
      radiusSelect.append(opt)
    })
    const currentRadius = String(selected.getStyle()?.['border-radius'] || '')
    radiusSelect.value = SIMPLE_RADIUS_OPTIONS.some(o => o.value === currentRadius) ? currentRadius : ''
    radiusSelect.onchange = () => applyStyle(selected, 'border-radius', radiusSelect.value)

    // Padding
    const padSelect = el('select', 'simple-select')
    padSelect.setAttribute('aria-label', 'Inner spacing')
    SIMPLE_PADDING_OPTIONS.forEach(item => {
      const opt = el('option', undefined, item.label)
      opt.value = item.value
      padSelect.append(opt)
    })
    const currentPad = String(selected.getStyle()?.padding || '')
    padSelect.value = SIMPLE_PADDING_OPTIONS.some(o => o.value === currentPad) ? currentPad : ''
    padSelect.onchange = () => applyStyle(selected, 'padding', padSelect.value)

    // Animate preset
    const animSelect = el('select', 'simple-select simple-anim-select')
    animSelect.setAttribute('aria-label', 'Element animation')
    SIMPLE_ANIMATION_PRESETS.forEach(item => {
      const opt = el('option', undefined, item.label)
      opt.value = item.id
      animSelect.append(opt)
    })
    animSelect.value = detectAnimationPreset(selected)
    animSelect.onchange = () => {
      const preset = SIMPLE_ANIMATION_PRESETS.find(p => p.id === animSelect.value)
      setElementInteraction(selected, {
        hover: preset?.hover || '',
        entrance: preset?.entrance || '',
        motion: preset?.motion || '',
      })
      host.onChanged()
    }

    bar.append(bgControl, radiusSelect, padSelect, animSelect)

    if (isLink) {
      const linkBtn = el('button', 'simple-pill-btn', 'Link')
      linkBtn.type = 'button'
      linkBtn.title = 'Edit link URL and attributes'
      linkBtn.onclick = () => (host.onEditLink ? host.onEditLink() : host.onOpenInspector('settings'))
      bar.append(linkBtn)
    }

    // Quick arrange & More styles
    const actions = el('div', 'simple-quick-actions')
    const upBtn = el('button', 'simple-icon-toggle', '↑')
    upBtn.type = 'button'; upBtn.title = 'Move up'; upBtn.setAttribute('aria-label', 'Move up')
    upBtn.onclick = host.onMoveUp
    const downBtn = el('button', 'simple-icon-toggle', '↓')
    downBtn.type = 'button'; downBtn.title = 'Move down'; downBtn.setAttribute('aria-label', 'Move down')
    downBtn.onclick = host.onMoveDown
    const dupBtn = el('button', 'simple-pill-btn', 'Duplicate')
    dupBtn.type = 'button'
    dupBtn.onclick = host.onDuplicate
    const delBtn = el('button', 'simple-pill-btn simple-danger-btn', 'Delete')
    delBtn.type = 'button'
    delBtn.onclick = host.onDelete
    const moreBtn = el('button', 'simple-pill-btn simple-more-btn', 'More styles')
    moreBtn.type = 'button'
    moreBtn.title = 'Open full inspector panel'
    moreBtn.onclick = () => host.onOpenInspector('style')

    actions.append(upBtn, downBtn, dupBtn, delBtn, moreBtn)
    bar.append(actions)
  }

  const render = () => {
    host.toolbar.hidden = !active
    if (!active) return
    host.toolbar.replaceChildren()
    const wrapper = host.editor.getWrapper()
    const selected = host.editor.getSelected()
    if (!selected || selected === wrapper) {
      if (wrapper) renderPageState(wrapper)
      return
    }
    renderElementState(selected)
  }

  const setActive = (next: boolean) => {
    active = next
    render()
  }

  const onUpdate = () => { if (active) render() }
  host.editor.on('component:selected', onUpdate)
  host.editor.on('component:deselected', onUpdate)
  host.editor.on('component:toggled', onUpdate)
  host.editor.on('component:styleUpdate', onUpdate)
  host.editor.on('page:select', onUpdate)

  return {
    render,
    setActive,
    dispose: () => {
      host.editor.off('component:selected', onUpdate)
      host.editor.off('component:deselected', onUpdate)
      host.editor.off('component:toggled', onUpdate)
      host.editor.off('component:styleUpdate', onUpdate)
      host.editor.off('page:select', onUpdate)
    },
  }
}
