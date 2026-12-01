import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { duplicatePage, resolvePageFilename, updatePageSettings, validatePageSlug } from './page-settings'
import { renderPage } from './site-export'

let editor: Editor
function create() {
  editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
  editor.Pages.add({ id: 'about-id', name: 'About', component: '<main><h1>About</h1></main>' })
  return editor
}

afterEach(() => { editor?.destroy() })

describe('page settings, SEO, custom slugs and 404', () => {
  it('validates slugs and rejects reserved or malformed values', () => {
    expect(validatePageSlug('')).toBe('')
    expect(validatePageSlug('About-Us')).toBe('about-us')
    expect(() => validatePageSlug('index')).toThrow()
    expect(() => validatePageSlug('404')).toThrow()
    expect(() => validatePageSlug('bad slug!')).toThrow()
  })

  it('exports custom slug, SEO description, Open Graph and noindex safely', () => {
    const ed = create()
    const about = ed.Pages.get('about-id')!
    updatePageSettings(ed, about, {
      name: 'About Us',
      seoTitle: 'About <Studio>',
      seoDescription: 'Independent design studio "est. 2026".',
      slug: 'about-us',
      seoNoindex: true,
    })
    expect(resolvePageFilename(about, 1)).toBe('about-us.html')
    const html = renderPage(ed, 1, 'Demo')
    expect(html).toContain('<title>About &lt;Studio&gt;</title>')
    expect(html).toContain('name="description" content="Independent design studio &quot;est. 2026&quot;."')
    expect(html).toContain('property="og:title" content="About &lt;Studio&gt;"')
    expect(html).toContain('name="robots" content="noindex,nofollow"')
  })

  it('supports a unique custom 404 page and prevents slug collisions', () => {
    const ed = create()
    const p2 = ed.Pages.get('about-id')!
    const p3 = duplicatePage(ed, p2)
    expect(ed.Pages.getAll()).toHaveLength(3)
    expect(p3.getName()).toBe('About copy')

    updatePageSettings(ed, p2, { name: 'Not Found', is404: true })
    expect(resolvePageFilename(p2, 1)).toBe('404.html')

    // Setting another page as 404 clears the previous one cleanly.
    updatePageSettings(ed, p3, { name: 'Custom 404', is404: true })
    expect(resolvePageFilename(p3, 2)).toBe('404.html')
    expect(Boolean(p2.get('is404'))).toBe(false)

    // Duplicate slug on different pages is rejected.
    updatePageSettings(ed, p2, { name: 'Contact', slug: 'contact' })
    expect(() => updatePageSettings(ed, p3, { name: 'Contact 2', slug: 'contact' })).toThrow(/collide|already exports/i)
  })
})
