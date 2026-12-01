import { afterEach, describe, expect, it } from '@jest/globals'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { deserialize, serialize } from 'node:v8'
import grapesjs, { Editor } from 'grapesjs'
import { unzipSync, strFromU8 } from 'fflate'
import { baseCss, initialProject } from './templates'
import { ensureSharedLayout, sharedSymbol } from './shared-layout'
import { LocalCms } from './cms'
import { BUILTIN_DEVICES, BreakpointManager } from './breakpoints'
import { DesignTokenManager } from './design-tokens'
import { CustomCssManager } from './custom-css'
import { BUILTIN_CSS_PLUGINS, CssPluginManager } from './css-plugins'
import { updatePageSettings } from './page-settings'
import { setElementInteraction } from './interactions'
import { M2_SITE_BLOCKS } from './site-blocks'
import { buildSiteArchive } from './site-export'
import { parseProject, serializeProject } from './project-format'

Object.assign(globalThis, { structuredClone: (value: unknown) => deserialize(serialize(value)) })

const COFFEE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aThkAAAAASUVORK5CYII='

function createLikhaEditor() {
  const ed = grapesjs.init({
    headless: true,
    storageManager: false,
    telemetry: false,
    deviceManager: { devices: BUILTIN_DEVICES.map(d => ({ ...d })) },
    selectorManager: { appendTo: '', states: [{ name: 'hover', label: 'Hover' }, { name: 'focus', label: 'Focus' }] },
  })
  const cms = new LocalCms(ed)
  const breakpoints = new BreakpointManager(ed)
  const tokens = new DesignTokenManager(ed)
  const customCss = new CustomCssManager(ed)
  const cssPlugins = new CssPluginManager(ed)
  return { ed, cms, breakpoints, tokens, customCss, cssPlugins }
}

const activeEditors: Editor[] = []
afterEach(() => {
  while (activeEditors.length) {
    try { activeEditors.pop()?.destroy() } catch { /* GrapesJS headless symbol teardown */ }
  }
})

describe('End-to-end coffee shop website: build, export ZIP, and .likha.json reimport', () => {
  it('builds a complete multi-page coffee shop site, exports a secure standalone ZIP, and round-trips through .likha.json', async () => {
    const first = createLikhaEditor()
    activeEditors.push(first.ed)

    // 1. Initialize project, shared header/footer, design tokens, CSS plugin, custom CSS, and custom breakpoint.
    first.ed.loadProjectData(initialProject(true, first.ed.Parser.parseCss(baseCss)))
    ensureSharedLayout(first.ed)
    first.tokens.upsert({ name: 'color-brand', label: 'Espresso Brown', kind: 'color', value: '#6f4e37' })
    first.tokens.upsert({ name: 'color-accent', label: 'Crema Gold', kind: 'color', value: '#c88a4b' })
    first.tokens.upsert({ name: 'color-surface', label: 'Oat Milk', kind: 'color', value: '#faf6f1' })
    first.cssPlugins.install({ ...BUILTIN_CSS_PLUGINS[0], enabled: true }) // Glassmorphism UI
    first.customCss.set('.coffee-badge { letter-spacing: 0.08em; text-transform: uppercase; }')
    first.breakpoints.add({ name: 'Laptop', width: 1024, widthMedia: 1024 })

    // Customize shared header & footer across all pages.
    sharedSymbol(first.ed, 'header')!.components('<strong class="coffee-badge">Kape &amp; Co.</strong><a href="index.html">Home</a><a href="menu.html">Menu</a><a href="contact.html">Visit</a>')
    sharedSymbol(first.ed, 'footer')!.components('<p>Kape &amp; Co. · 142 Roastery Lane · Open daily 7am–6pm</p><a href="contact.html">Find us</a>')

    // Customize Homepage with interactive motion + glassmorphism card.
    const homePage = first.ed.Pages.getAll()[0]
    updatePageSettings(first.ed, homePage, {
      name: 'Home',
      seoTitle: 'Kape & Co. — Small-Batch Local Coffee',
      seoDescription: 'Freshly roasted espresso, pour-overs, and house pastries baked every morning.',
    })
    const homeMain = homePage.getMainComponent()
    const [heroSection] = homeMain.append(`<section class="hero">
      <p class="eyebrow coffee-badge">Small-Batch Roastery</p>
      <h1 class="likha-motion-typewriter">Freshly roasted, poured with care.</h1>
      <p class="lead">Single-origin espresso, oat lattes, and warm cardamom buns in the heart of town.</p>
      <div class="likha-glass likha-motion-tilt" style="max-width:420px;margin-top:24px">
        <h3>Morning Hours</h3>
        <p>Monday – Sunday · 7:00 AM – 6:00 PM</p>
        <a class="button" href="menu.html">Explore the menu</a>
      </div>
    </section>`, { at: 1 })
    const ctaLink = heroSection.components().at(3).components().at(2)
    setElementInteraction(ctaLink, { hover: 'likha-hover-lift' })

    // Set a real :hover rule on .button (verifying no max-width: 0px bug).
    first.ed.select(ctaLink)
    first.ed.Selectors.setState('hover')
    await new Promise(resolve => setTimeout(resolve, 20))
    first.ed.Css.setRule('.button:hover', { 'background-color': '#c88a4b' })
    first.ed.Selectors.setState('')

    // 2. Add Menu page with uploaded coffee image asset & CMS Specials collection (1 published, 1 private draft).
    first.ed.Assets.add({ src: COFFEE_PNG, name: 'latte-art.png' })
    const menuPage = first.ed.Pages.add({
      id: 'menu-page-id',
      name: 'Menu',
      component: `<main class="wrap">
        <h1>Our Coffee Menu</h1>
        <p class="lead">Crafted daily with ethically sourced beans.</p>
        <div class="grid">
          <article class="card likha-motion-tilt"><img src="${COFFEE_PNG}" alt="Velvet oat latte"><h3>Velvet Oat Latte</h3><p>$5.25 · Double espresso with steamed oat milk.</p></article>
          <article class="card likha-motion-tilt"><img src="${COFFEE_PNG}" alt="Pour over"><h3>Single-Origin Pour Over</h3><p>$4.75 · Bright citrus and dark chocolate notes.</p></article>
          <article class="card likha-motion-tilt"><img src="${COFFEE_PNG}" alt="Cold brew"><h3>24-Hour Cold Brew</h3><p>$4.95 · Smooth, bold, served over crystal ice.</p></article>
        </div>
      </main>`,
    })
    updatePageSettings(first.ed, menuPage, {
      name: 'Menu',
      slug: 'menu',
      seoTitle: 'Menu · Kape & Co.',
      seoDescription: 'Espresso, pour-overs, cold brew, and seasonal coffee specials.',
    })
    first.cms.apply({
      version: 1,
      collections: [{
        id: 'specials',
        name: 'Seasonal Specials',
        entries: [
          { id: 'ube-latte', title: 'Iced Ube Espresso', slug: 'iced-ube-espresso', summary: 'Creamy purple yam meets rich double espresso.', body: 'Our signature Filipino-inspired seasonal drink.', image: COFFEE_PNG, published: true },
          { id: 'secret-winter', title: 'Secret Winter Menu Draft', slug: 'secret-winter', summary: 'Not launched yet', body: 'Internal recipe notes.', image: '', published: false },
        ],
      }],
    })
    first.ed.Pages.select(menuPage)
    first.cms.insertCollection('specials')

    // 3. Add Contact page with M2 Contact Form + FAQ accordion.
    const contactBlock = M2_SITE_BLOCKS.find(b => b.id === 'contact-form')!.content
    const faqBlock = M2_SITE_BLOCKS.find(b => b.id === 'faq-accordion')!.content
    const contactPage = first.ed.Pages.add({
      id: 'contact-page-id',
      name: 'Contact',
      component: `<main>${contactBlock}${faqBlock}</main>`,
    })
    updatePageSettings(first.ed, contactPage, {
      name: 'Contact & Visit',
      slug: 'contact',
      seoTitle: 'Visit Us · Kape & Co.',
      seoDescription: 'Find Kape & Co. at 142 Roastery Lane or send us a catering inquiry.',
    })

    // 4. Add Custom 404 page with noindex.
    const notFoundPage = first.ed.Pages.add({
      id: 'not-found-id',
      name: 'Not Found',
      component: '<main class="wrap" style="text-align:center;padding:80px 24px"><h1>404 — Cup empty.</h1><p>We couldn’t find that page.</p><a class="button" href="index.html">Back to Kape &amp; Co.</a></main>',
    })
    updatePageSettings(first.ed, notFoundPage, {
      name: 'Page Not Found',
      seoTitle: '404 · Kape & Co.',
      seoNoindex: true,
      is404: true,
    })

    // Ensure shared header/footer are linked onto all newly added pages.
    ensureSharedLayout(first.ed)

    // 5. Export standalone website ZIP and verify structure, content, and security.
    const zipBytes = await buildSiteArchive(first.ed, 'Kape & Co.')
    const files = unzipSync(zipBytes)
    const filenames = Object.keys(files).sort()

    expect(filenames).toEqual([
      '404.html',
      'README.txt',
      '_headers',
      'assets/image-1.png',
      'assets/likha-motion.js',
      'cms-specials-iced-ube-espresso.html',
      'contact.html',
      'index.html',
      'menu.html',
    ].sort())

    // Verify private drafts & editable project files are NEVER leaked into the public ZIP.
    expect(files['project.silex.json']).toBeUndefined()
    expect(files['project.likha.json']).toBeUndefined()
    const homeHtml = strFromU8(files['index.html'])
    const menuHtml = strFromU8(files['menu.html'])
    const contactHtml = strFromU8(files['contact.html'])
    const page404Html = strFromU8(files['404.html'])
    const specialHtml = strFromU8(files['cms-specials-iced-ube-espresso.html'])
    const headers = strFromU8(files['_headers'])

    expect(headers).toContain('X-Content-Type-Options: nosniff')
    expect(headers).toContain('script-src \'self\'')
    expect(headers).not.toContain('unsafe-eval')

    for (const html of [homeHtml, menuHtml, contactHtml, page404Html, specialHtml]) {
      expect(html).toContain('Kape &amp; Co.')
      expect(html).toContain('142 Roastery Lane')
      expect(html).toContain('--color-brand:#6f4e37;')
      expect(html).toContain('.likha-glass')
      expect(html).toContain('.coffee-badge')
      expect(html).not.toContain('Secret Winter Menu Draft')
      expect(html).not.toContain('max-width: 0px')
      expect(html).not.toContain('vibe-preview.js')
    }
    expect(homeHtml).toContain('assets/likha-motion.js')
    expect(homeHtml).toContain('.button:hover')
    expect(menuHtml).toContain('src="assets/image-1.png"')
    expect(menuHtml).toContain('href="cms-specials-iced-ube-espresso.html"')
    expect(contactHtml).toContain('name="_gotcha"')
    expect(page404Html).toContain('name="robots" content="noindex,nofollow"')
    expect(page404Html).toContain('404 — Cup empty.')

    // 6. Export editable .likha.json project file and re-import into a completely fresh editor instance.
    const exportedJson = serializeProject('Kape & Co.', first.ed.getProjectData())
    const parsed = parseProject(exportedJson)
    expect(parsed.format).toBe('likha-web')
    expect(parsed.version).toBe(1)
    expect(parsed.name).toBe('Kape & Co.')

    const second = createLikhaEditor()
    activeEditors.push(second.ed)
    second.ed.loadProjectData(structuredClone(parsed.data))

    // Verify all M1/M2 project state survived export -> parse -> reimport identically.
    expect(second.ed.Pages.getAll()).toHaveLength(5) // Home, Menu, Contact, 404, + 1 published CMS detail
    expect(second.tokens.list().find(t => t.name === '--color-brand')?.value).toBe('#6f4e37')
    expect(second.cssPlugins.list().map(p => p.id)).toEqual(['likha-glassmorphism'])
    expect(second.customCss.get()).toContain('.coffee-badge')
    expect(second.breakpoints.list().map(b => b.name)).toEqual(['Laptop'])
    // Private CMS draft is preserved in the editable backup!
    expect(second.cms.get().collections[0].entries).toHaveLength(2)
    expect(second.cms.get().collections[0].entries[1].title).toBe('Secret Winter Menu Draft')

    // Re-exporting from the re-imported editor produces the exact same file set!
    const reExportedFiles = unzipSync(await buildSiteArchive(second.ed, parsed.name))
    expect(Object.keys(reExportedFiles).sort()).toEqual(filenames)

    if (process.env.LIKHA_EXPORT_DEMO_DIR) {
      const outDir = process.env.LIKHA_EXPORT_DEMO_DIR
      for (const [rel, content] of Object.entries(reExportedFiles)) {
        const dest = join(outDir, rel)
        mkdirSync(dirname(dest), { recursive: true })
        writeFileSync(dest, content)
      }
      writeFileSync(join(outDir, 'kape-and-co.likha.json'), exportedJson)
    }
  })
})
