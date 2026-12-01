import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { unzipSync, strFromU8 } from 'fflate'
import { INTERACTIONS_CSS, getElementInteraction, htmlUsesInteractions, htmlUsesInteractiveRuntime, setElementInteraction } from './interactions'
import { CustomCssManager, validateCustomCss } from './custom-css'
import { buildSiteArchive } from './site-export'

let editor: Editor
afterEach(() => { editor?.destroy() })

describe('pure-CSS & interactive motion and custom CSS', () => {
  it('applies and swaps hover, entrance, interactive motion and speed classes without clobbering user classes', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    editor.setComponents('<main><a class="button primary" href="#">Go</a></main>')
    const btn = editor.getWrapper()!.components().at(0).components().at(0)

    setElementInteraction(btn, { hover: 'likha-hover-lift', entrance: 'likha-motion-typewriter', motion: 'likha-motion-tilt', speed: 'likha-speed-fast' })
    expect(getElementInteraction(btn)).toEqual({ hover: 'likha-hover-lift', entrance: 'likha-motion-typewriter', motion: 'likha-motion-tilt', speed: 'likha-speed-fast' })
    expect(btn.getClasses()).toContain('button')
    expect(btn.getClasses()).toContain('primary')
    expect(htmlUsesInteractions(btn.toHTML())).toBe(true)
    expect(htmlUsesInteractiveRuntime(btn.toHTML())).toBe(true)

    setElementInteraction(btn, { hover: 'likha-hover-grow', entrance: '', motion: '' })
    expect(getElementInteraction(btn)).toEqual({ hover: 'likha-hover-grow', entrance: '', motion: '', speed: 'likha-speed-fast' })
    expect(htmlUsesInteractiveRuntime(btn.toHTML())).toBe(false)
    expect(INTERACTIONS_CSS).toContain('prefers-reduced-motion:reduce')
    expect(INTERACTIONS_CSS).toContain('@view-transition{navigation:auto}')
  })

  it('bundles assets/likha-motion.js and script-src self only when interactive motion is used', async () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    editor.setComponents('<main><h1 class="likha-motion-typewriter">Hello</h1><div class="card likha-motion-tilt">Card</div></main>')
    const files = unzipSync(await buildSiteArchive(editor, 'Motion site'))
    expect(files['assets/likha-motion.js']).toBeDefined()
    expect(strFromU8(files['index.html'])).toContain('assets/likha-motion.js')
    expect(strFromU8(files['_headers'])).toContain('script-src \'self\'')
    expect(strFromU8(files['assets/likha-motion.js'])).toContain('prefers-reduced-motion')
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
