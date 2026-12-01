import { jest } from '@jest/globals'
import grapesjs, { type Editor } from 'grapesjs'
import { unzipSync, strFromU8 } from 'fflate'
import { createSimpleModeController, applyRailLabelsForMode } from './ui/simple-mode'
import { bindPropertySearch } from './ui/inspector'
import { buildSafeEmbedHtml, parseEmbedInput, sanitizeCustomHtml } from './custom-html'
import { parseProject, serializeProject, validateProject } from './project-format'
import { buildSiteArchive } from './site-export'
import { DesignTokenManager } from './design-tokens'
import { CustomCssManager } from './custom-css'
import { CssPluginManager } from './css-plugins'
import { getElementInteraction } from './interactions'

describe('Full 3-Mode Integration & Adversarial Security Suite', () => {
  const editors: Editor[] = []

  afterEach(() => {
    while (editors.length) {
      const ed = editors.pop()
      try { ed?.destroy() } catch { /* ignore headless teardown */ }
    }
    document.body.innerHTML = ''
    delete document.body.dataset.mode
  })

  function createHeadlessEditor(html = '<main><h1 style="color:#abc;font-size:clamp(1rem,2vw,2rem)">Title</h1><p>Body</p></main>') {
    const host = document.createElement('div')
    document.body.append(host)
    const ed = grapesjs.init({
      container: host,
      headless: true,
      storageManager: false,
      telemetry: false,
      styleManager: {
        sectors: [
          { id: 'typography', name: 'Typography', open: true, properties: ['font-size', 'color'] },
          { id: 'position', name: 'Position & overflow', open: false, properties: ['position', 'z-index'] },
          { id: 'extra', name: 'Effects', open: false, properties: ['transform', 'transition'] },
        ],
      },
    })
    editors.push(ed)
    ed.setComponents(html)
    return ed
  }

  test('seamless 3-mode workflow (Simple -> Guided -> Advanced -> Simple) preserves all styles and handles edge cases', async () => {
    document.body.innerHTML = `
      <nav class="tool-rail">
        <button data-tab="blocks"><span class="rail-label">Add</span></button>
        <button data-tab="site"><span class="rail-label">Site</span></button>
      </nav>
      <div id="simple-toolbar" hidden></div>
      <input id="style-search" type="search">
      <div id="styles"></div>
      <p id="style-search-status" hidden></p>
    `
    const ed = createHeadlessEditor()
    const tokens = new DesignTokenManager(ed)
    const customCss = new CustomCssManager(ed)
    const plugins = new CssPluginManager(ed)
    tokens.upsert({ name: '--likha-accent', label: 'Brand', value: '#6b4423', kind: 'color' })
    plugins.toggle('glassmorphism', true)

    const toolbar = document.getElementById('simple-toolbar')!
    const simpleCtrl = createSimpleModeController({
      editor: ed,
      toolbar,
      getTokens: () => tokens.list(),
      onChanged: jest.fn(),
      onOpenPanel: jest.fn(),
      onOpenInspector: jest.fn(),
      onDuplicate: jest.fn(),
      onDelete: jest.fn(),
      onMoveUp: jest.fn(),
      onMoveDown: jest.fn(),
    })

    const searchInput = document.getElementById('style-search') as HTMLInputElement
    const stylesRoot = document.getElementById('styles')!
    const statusEl = document.getElementById('style-search-status')!
    const propSearch = bindPropertySearch(ed, searchInput, stylesRoot, statusEl)

    // 1. SIMPLE MODE: edit heading with clamp() font-size & 3-digit hex color edge case
    document.body.dataset.mode = 'simple'
    applyRailLabelsForMode('simple')
    simpleCtrl.setActive(true)
    expect(document.querySelector('[data-tab="blocks"] .rail-label')?.textContent).toBe('Elements')

    const main = ed.getWrapper()!.components().at(0)
    const h1 = main.components().at(0)
    ed.select(h1)

    // Edge case: clamp() font size falls back cleanly to 16px without NaN
    const sizeInput = toolbar.querySelector<HTMLInputElement>('.simple-size-input')!
    expect(sizeInput.value).toBe('16')
    toolbar.querySelector<HTMLButtonElement>('button[aria-label="Increase font size"]')!.click()
    expect(h1.getStyle()['font-size']).toBe('18px')

    // Apply Brand token, Bold, and 3D Tilt in Simple mode
    toolbar.querySelector<HTMLButtonElement>('button[aria-label="Use brand color Brand"]')!.click()
    toolbar.querySelector<HTMLButtonElement>('button[aria-label="Bold"]')!.click()
    const animSelect = toolbar.querySelector<HTMLSelectElement>('select[aria-label="Element animation"]')!
    animSelect.value = 'tilt-3d'
    animSelect.dispatchEvent(new Event('change'))

    // Insert Google Maps + Calendly embeds + Custom HTML
    main.append(buildSafeEmbedHtml(parseEmbedInput('https://www.google.com/maps/embed?pb=!1m18')))
    main.append(buildSafeEmbedHtml(parseEmbedInput('https://calendly.com/kape-co/30min')))
    main.append(sanitizeCustomHtml('<section class="custom-badge"><p>Open Daily</p></section>').html)

    // Edge case: CSS comment containing literal </body> should NOT corrupt motion script injection!
    customCss.set('/* Keep scripts before </body> */ .custom-badge { padding: 12px; }')

    // 2. GUIDED MODE: inspector search hides position/extra
    document.body.dataset.mode = 'guided'
    applyRailLabelsForMode('guided')
    simpleCtrl.setActive(false)
    expect(toolbar.hidden).toBe(true)
    expect(document.querySelector('[data-tab="blocks"] .rail-label')?.textContent).toBe('Add')
    searchInput.value = 'z-index'
    searchInput.dispatchEvent(new Event('input'))
    expect(statusEl.textContent).toContain('Advanced mode offers more properties')

    // 3. ADVANCED MODE: inspector search finds z-index
    document.body.dataset.mode = 'advanced'
    propSearch.refresh()
    expect(statusEl.textContent).toBe('1 matching property')

    // 4. BACK TO SIMPLE MODE: all edits preserved
    document.body.dataset.mode = 'simple'
    simpleCtrl.setActive(true)
    expect(h1.getStyle()['font-size']).toBe('18px')
    expect(h1.getStyle()['font-weight']).toBe('700')
    expect(h1.getStyle().color).toBe('var(--likha-accent)')
    expect(getElementInteraction(h1).motion).toBe('likha-motion-tilt')

    // Export ZIP and verify security headers + intact </body> script placement
    const zipBytes = await buildSiteArchive(ed, 'Three Mode Test')
    const files = unzipSync(zipBytes)
    const indexHtml = strFromU8(files['index.html'])
    const headers = strFromU8(files['_headers'])

    // Verify </body> comment inside <style> did NOT trick script injection
    const styleCloseIdx = indexHtml.indexOf('</style>')
    const motionScriptIdx = indexHtml.indexOf('<script defer src="assets/likha-motion.js"></script>')
    expect(motionScriptIdx).toBeGreaterThan(styleCloseIdx)

    // Verify least-privilege frame-src CSP contains ONLY exact embedded origins
    expect(headers).toContain('frame-src https://calendly.com https://www.google.com')
    expect(headers).not.toContain('frame-src *')
    expect(headers).toContain('script-src \'self\'')

    // Round-trip .likha.json export -> parseProject -> re-import into fresh editor
    const exportedJson = serializeProject('Three Mode Test', ed.getProjectData())
    const parsed = parseProject(exportedJson)
    const ed2 = createHeadlessEditor()
    ed2.loadProjectData(parsed.data)
    const zipBytes2 = await buildSiteArchive(ed2, parsed.name)
    const files2 = unzipSync(zipBytes2)
    expect(strFromU8(files2['_headers'])).toBe(headers)

    propSearch.dispose()
    simpleCtrl.dispose()
  })

  test('blocks adversarial XSS, CSS breakout, unsafe iframes, entity smuggling, and prototype pollution', () => {
    const basePage = (component: unknown) => ({ pages: [{ id: 'home', component }] })

    // 1. Prototype pollution
    const polluted = JSON.parse('{"pages":[{"id":"home","component":"<p>ok</p>"}],"__proto__":{"polluted":true}}')
    expect(() => validateProject(polluted)).toThrow(/Unsafe project property/i)

    // 2. Custom CSS breakout & @import / behavior / expression
    expect(() => validateProject({
      ...basePage('<p>ok</p>'),
      vibeCustomCss: '</style><script>alert(1)</script>',
    })).toThrow()
    expect(() => validateProject({
      ...basePage('<p>ok</p>'),
      vibeCustomCss: '@import url("https://evil.example/x.css");',
    })).toThrow()
    expect(() => validateProject({
      ...basePage('<p>ok</p>'),
      vibeCustomCss: 'body { behavior: url(xss.htc); }',
    })).toThrow()

    // 3. Malicious CSS Plugin payload on import
    expect(() => validateProject({
      ...basePage('<p>ok</p>'),
      vibeCssPlugins: [{ id: 'evil', name: 'Evil', css: '@import url(https://evil.example/a.css);', enabled: true }],
    })).toThrow()

    // 4. Inline style CSS injection
    expect(() => validateProject({
      pages: [{ id: 'home', frames: [{ component: { tagName: 'div', style: { background: 'url(javascript:alert(1))' } } }] }],
    })).toThrow(/Unsafe CSS value/i)

    // 5. Unsandboxed iframe, srcdoc iframe, http iframe, localhost SSRF iframe, type=iframe without tagName
    expect(() => validateProject(basePage('<iframe src="https://example.com"></iframe>'))).toThrow(/sandboxed HTTPS iframe/i)
    expect(() => validateProject(basePage('<iframe src="https://example.com" sandbox="allow-scripts allow-top-navigation"></iframe>'))).toThrow(/sandboxed HTTPS iframe/i)
    expect(() => validateProject(basePage('<iframe src="https://example.com" srcdoc="<script>alert(1)</script>" sandbox="allow-scripts"></iframe>'))).toThrow(/sandboxed HTTPS iframe/i)
    expect(() => validateProject(basePage('<iframe src="http://example.com" sandbox="allow-scripts"></iframe>'))).toThrow(/sandboxed HTTPS iframe/i)
    expect(() => validateProject(basePage('<iframe src="https://169.254.169.254/latest" sandbox="allow-scripts"></iframe>'))).toThrow(/sandboxed HTTPS iframe/i)
    expect(() => validateProject({
      pages: [{ id: 'home', frames: [{ component: { type: 'iframe', attributes: { src: 'javascript:alert(1)' } } }] }],
    })).toThrow(/sandboxed HTTPS iframe/i)

    // 6. Entity-smuggled javascript: URI
    expect(() => validateProject({
      pages: [{ id: 'home', frames: [{ component: { tagName: 'a', attributes: { href: 'javascript&colon;alert(1)' } } }] }],
    })).toThrow(/Unsafe URL/i)

    // 7. Excessive nesting DoS (> 70 depth)
    let deep: Record<string, unknown> = { tagName: 'div' }
    for (let i = 0; i < 80; i++) deep = { tagName: 'div', components: [deep] }
    expect(() => validateProject({ pages: [{ id: 'home', frames: [{ component: deep }] }] })).toThrow(/complexity/i)
  })

  test('emits strict frame-src none and script-src none when site has no embeds or motion', async () => {
    const ed = createHeadlessEditor('<main><h1>Static Page</h1><p>Zero JS, zero embeds.</p></main>')
    const zipBytes = await buildSiteArchive(ed, 'Pure Static')
    const files = unzipSync(zipBytes)
    const headers = strFromU8(files['_headers'])
    expect(headers).toContain('script-src \'none\'')
    expect(headers).toContain('frame-src \'none\'')
    expect(files['assets/likha-motion.js']).toBeUndefined()
  })
})
