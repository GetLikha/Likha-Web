import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { INTERACTIONS_CSS, getElementInteraction, htmlUsesInteractions, setElementInteraction } from './interactions'
import { CustomCssManager, validateCustomCss } from './custom-css'

let editor: Editor
afterEach(() => { editor?.destroy() })

describe('pure-CSS interactions and custom CSS', () => {
  it('applies and swaps hover, entrance and speed classes without clobbering user classes', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    editor.setComponents('<main><a class="button primary" href="#">Go</a></main>')
    const btn = editor.getWrapper()!.components().at(0).components().at(0)

    setElementInteraction(btn, { hover: 'likha-hover-lift', entrance: 'likha-anim-slide-up', speed: 'likha-speed-fast' })
    expect(getElementInteraction(btn)).toEqual({ hover: 'likha-hover-lift', entrance: 'likha-anim-slide-up', speed: 'likha-speed-fast' })
    expect(btn.getClasses()).toContain('button')
    expect(btn.getClasses()).toContain('primary')
    expect(htmlUsesInteractions(btn.toHTML())).toBe(true)

    setElementInteraction(btn, { hover: 'likha-hover-grow', entrance: '' })
    expect(getElementInteraction(btn)).toEqual({ hover: 'likha-hover-grow', entrance: '', speed: 'likha-speed-fast' })
    expect(INTERACTIONS_CSS).toContain('prefers-reduced-motion:reduce')
  })

  it('validates and persists sandboxed custom CSS safely', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    const mgr = new CustomCssManager(editor)

    expect(() => validateCustomCss('body { background: url(javascript:alert(1)); }')).toThrow()
    expect(() => validateCustomCss('@import url("https://evil.example/a.css");')).toThrow()
    expect(() => validateCustomCss('a{} </style><script>alert(1)</script>')).toThrow()
    expect(() => validateCustomCss('a'.repeat(33000))).toThrow()

    mgr.set('.hero h1 { letter-spacing: -0.04em; }')
    const saved = editor.getProjectData() as Record<string, unknown>
    expect(saved.vibeCustomCss).toBe('.hero h1 { letter-spacing: -0.04em; }')

    mgr.set('')
    editor.loadProjectData(saved)
    expect(mgr.get()).toBe('.hero h1 { letter-spacing: -0.04em; }')
  })
})
