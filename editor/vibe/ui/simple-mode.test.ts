import { jest } from '@jest/globals'
import grapesjs, { type Editor } from 'grapesjs'
import {
  applyRailLabelsForMode,
  createSimpleModeController,
  MODE_STORAGE_KEY,
  parseEditorMode,
  readSavedMode,
  saveEditorMode,
} from './simple-mode'
import { getElementInteraction } from '../interactions'

describe('Simple mode (Canva-style UI)', () => {
  let editor: Editor | undefined

  afterEach(() => {
    try { editor?.destroy() } catch { /* ignore headless teardown */ }
    editor = undefined
    document.body.innerHTML = ''
  })

  function mountEditor(html: string) {
    document.body.innerHTML = '<div id="gjs"></div><div id="simple-toolbar" hidden></div>'
    editor = grapesjs.init({
      container: '#gjs',
      headless: true,
      storageManager: false,
      telemetry: false,
    })
    editor.setComponents(html)
    return { editor, toolbar: document.getElementById('simple-toolbar')! }
  }

  test('parses and persists editor modes with safe fallback', () => {
    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
    }
    expect(parseEditorMode('simple')).toBe('simple')
    expect(parseEditorMode('guided')).toBe('guided')
    expect(parseEditorMode('advanced')).toBe('advanced')
    expect(parseEditorMode('unknown')).toBe('simple')
    expect(readSavedMode(fakeStorage)).toBe('simple')

    saveEditorMode('guided', fakeStorage)
    expect(store.get(MODE_STORAGE_KEY)).toBe('guided')
    expect(readSavedMode(fakeStorage)).toBe('guided')
  })

  test('switches tool rail labels between Canva-style and standard labels', () => {
    document.body.innerHTML = `
      <nav class="tool-rail">
        <button data-tab="blocks"><span class="rail-label">Add</span></button>
        <button data-tab="layers"><span class="rail-label">Layers</span></button>
        <button data-tab="assets"><span class="rail-label">Assets</span></button>
        <button data-tab="site"><span class="rail-label">Site</span></button>
      </nav>
    `
    applyRailLabelsForMode('simple')
    expect(document.querySelector('[data-tab="blocks"] .rail-label')?.textContent).toBe('Elements')
    expect(document.querySelector('[data-tab="layers"] .rail-label')?.textContent).toBe('Position')
    expect(document.querySelector('[data-tab="assets"] .rail-label')?.textContent).toBe('Uploads')
    expect(document.querySelector('[data-tab="site"] .rail-label')?.textContent).toBe('Brand')

    applyRailLabelsForMode('guided')
    expect(document.querySelector('[data-tab="blocks"] .rail-label')?.textContent).toBe('Add')
    expect(document.querySelector('[data-tab="layers"] .rail-label')?.textContent).toBe('Layers')
    expect(document.querySelector('[data-tab="assets"] .rail-label')?.textContent).toBe('Assets')
    expect(document.querySelector('[data-tab="site"] .rail-label')?.textContent).toBe('Site')
  })

  test('renders page-level controls when nothing is selected and element controls on selection', () => {
    const { editor: ed, toolbar } = mountEditor('<section><h1 id="hero">Hello Shop</h1><img id="photo" src="https://example.com/a.jpg" alt="Coffee"></section>')
    const onChanged = jest.fn()
    const onOpenPanel = jest.fn()
    const onOpenInspector = jest.fn()
    const onDuplicate = jest.fn()
    const onDelete = jest.fn()

    const ctrl = createSimpleModeController({
      editor: ed,
      toolbar,
      getTokens: () => [{ name: '--likha-accent', label: 'Brand Accent', value: '#6b4423', kind: 'color' }],
      onChanged,
      onOpenPanel,
      onOpenInspector,
      onDuplicate,
      onDelete,
      onMoveUp: jest.fn(),
      onMoveDown: jest.fn(),
    })

    expect(toolbar.hidden).toBe(true)
    ctrl.setActive(true)
    expect(toolbar.hidden).toBe(false)
    expect(toolbar.textContent).toContain('Page')

    // Page entrance select updates wrapper interaction class
    const pageTransition = toolbar.querySelector<HTMLSelectElement>('select[aria-label="Page entrance effect"]')!
    pageTransition.value = 'likha-anim-fade'
    pageTransition.dispatchEvent(new Event('change'))
    expect(getElementInteraction(ed.getWrapper()).entrance).toBe('likha-anim-fade')

    // Select heading
    const section = ed.getWrapper()!.components().at(0)
    const heading = section.components().at(0)
    expect(heading).toBeDefined()
    ed.select(heading)
    expect(toolbar.textContent).toContain('Headline')

    // Font size stepper
    const incBtn = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Increase font size"]')!
    incBtn.click()
    expect(heading.getStyle()['font-size']).toBe('18px')

    // Bold toggle
    const boldBtn = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Bold"]')!
    boldBtn.click()
    expect(heading.getStyle()['font-weight']).toBe('700')

    // Center align
    const centerBtn = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Align center"]')!
    centerBtn.click()
    expect(heading.getStyle()['text-align']).toBe('center')

    // Brand color quick swatch applies CSS custom property
    const brandDot = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Use brand color Brand Accent"]')!
    brandDot.click()
    expect(heading.getStyle().color).toBe('var(--likha-accent)')

    // Animation preset applies interactive motion class
    const animSelect = toolbar.querySelector<HTMLSelectElement>('select[aria-label="Element animation"]')!
    animSelect.value = 'tilt-3d'
    animSelect.dispatchEvent(new Event('change'))
    expect(getElementInteraction(heading).motion).toBe('likha-motion-tilt')

    // Quick arrange & More styles
    toolbar.querySelector<HTMLButtonElement>('.simple-more-btn')!.click()
    expect(onOpenInspector).toHaveBeenCalledWith('style')

    // Select image -> shows Replace image & Image fit
    const img = section.components().at(1)
    expect(img).toBeDefined()
    ed.select(img)
    expect(toolbar.textContent).toContain('Replace image')
    expect(toolbar.querySelector('select[aria-label="Image fit"]')).not.toBeNull()

    // Deactivating hides toolbar without touching styles
    ctrl.setActive(false)
    expect(toolbar.hidden).toBe(true)
    expect(heading.getStyle()['font-weight']).toBe('700')
    expect(getElementInteraction(heading).motion).toBe('likha-motion-tilt')
    ctrl.dispose()
  })
})
