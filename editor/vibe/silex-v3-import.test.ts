import grapesjs, { type Editor } from 'grapesjs'
import { unzipSync, strFromU8 } from 'fflate'
import { isSilexV3Project } from './silex-v3-import'
import { parseProject } from './project-format'
import { buildSiteArchive } from './site-export'

describe('Experimental Silex V3 project file support', () => {
  let editor: Editor | undefined

  afterEach(() => {
    try { editor?.destroy() } catch { /* ignore headless teardown */ }
    editor = undefined
    document.body.innerHTML = ''
  })

  test('distinguishes Silex V3 website.json from native Likha Web and invalid objects', () => {
    expect(isSilexV3Project({ pages: [{ id: 'home', frames: [] }], styles: [], assets: [] })).toBe(true)
    expect(isSilexV3Project({ format: 'likha-web', version: 1, name: 'X', data: { pages: [{}] } })).toBe(false)
    expect(isSilexV3Project({ pages: [] })).toBe(false)
    expect(isSilexV3Project(null)).toBe(false)
  })

  test('rejects split-page Silex V3 website.json with a clear message', () => {
    const split = JSON.stringify({
      pagesFolder: 'pages',
      pages: [
        { id: 'home', name: 'Home', isFile: true },
        { id: 'about', name: 'About', isFile: true },
      ],
      styles: [],
      assets: [],
    })
    expect(() => parseProject(split)).toThrow(/split page files/i)
  })

  test('imports, sanitizes, and exports a realistic Silex V3 multi-page project with warnings', async () => {
    const silexV3 = {
      pagesFolder: 'pages',
      settings: {
        title: 'Bakery Silex Site',
        description: 'Migrated from Silex V3',
        head: '<script src="https://tracker.example/a.js"></script>',
      },
      dataSources: [{ id: 'wp', type: 'graphql' }],
      pages: [
        {
          id: 'home',
          name: 'Home',
          frames: [{
            id: 'f1',
            component: {
              type: 'wrapper',
              components: [
                {
                  tagName: 'section',
                  attributes: { class: 'hero', onclick: 'alert(1)' },
                  components: [
                    { tagName: 'h1', content: 'Fresh Sourdough Daily' },
                    { tagName: 'script', content: 'alert("xss")' },
                    { tagName: 'img', attributes: { src: '/api/website/assets/bread.jpg', alt: 'Bread' } },
                    { tagName: 'iframe', attributes: { src: 'https://www.google.com/maps/embed?pb=!1m18' } },
                    { tagName: 'iframe', attributes: { src: 'http://evil.example/bad' } },
                    { tagName: 'a', attributes: { href: 'javascript:alert(1)' }, content: 'Bad link' },
                  ],
                },
              ],
            },
          }],
        },
        {
          id: 'p-about',
          name: 'About Us',
          permalink: '/about-us/',
          component: '<main><h1>Our Story</h1><script>alert(1)</script><p>Family owned since 1998.</p></main>',
        },
        {
          id: 'p-404',
          name: 'Not Found',
          permalink: '/404.html',
          component: '<main><h1>404 Not Found</h1></main>',
        },
      ],
      styles: [
        { selectors: ['.hero'], mediaText: '(max-width: 0px)', style: { padding: '48px', background: 'url(javascript:alert(1))' } },
      ],
      assets: [
        { type: 'image', src: '/api/website/assets/bread.jpg', name: 'bread.jpg' },
        { type: 'image', src: 'https://images.example.com/loaf.jpg', name: 'loaf.jpg' },
      ],
    }

    const parsed = parseProject(JSON.stringify(silexV3), 'fallback')
    expect(parsed.format).toBe('likha-web')
    expect(parsed.importedFrom).toBe('silex-v3')
    expect(parsed.name).toBe('Bakery Silex Site')
    expect(parsed.data.pages).toHaveLength(3)
    expect(parsed.data.assets).toHaveLength(1)
    expect(parsed.warnings?.join('\n')).toMatch(/custom <head>/i)
    expect(parsed.warnings?.join('\n')).toMatch(/dataSources/i)
    expect(parsed.warnings?.join('\n')).toMatch(/server-local image/i)
    expect(parsed.warnings?.join('\n')).toMatch(/unsupported or executable/i)

    // Load into headless GrapesJS and export static ZIP
    const host = document.createElement('div')
    document.body.append(host)
    editor = grapesjs.init({ container: host, headless: true, storageManager: false, telemetry: false })
    editor.loadProjectData(parsed.data)

    const zipBytes = await buildSiteArchive(editor, parsed.name)
    const files = unzipSync(zipBytes)
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['index.html', 'about-us.html', '404.html', '_headers']))

    const indexHtml = strFromU8(files['index.html'])
    const aboutHtml = strFromU8(files['about-us.html'])
    const headers = strFromU8(files['_headers'])

    expect(indexHtml).toContain('Fresh Sourdough Daily')
    expect(indexHtml).toContain('https://www.google.com/maps/embed?pb=!1m18')
    expect(indexHtml).not.toContain('evil.example')
    expect(indexHtml).not.toContain('alert(')
    expect(indexHtml).not.toContain('onclick')
    expect(indexHtml).not.toContain('max-width: 0px')
    expect(aboutHtml).toContain('Family owned since 1998.')
    expect(aboutHtml).not.toContain('<script')
    expect(headers).toContain('script-src \'none\'')
    expect(headers).toContain('frame-src https://www.google.com')
  })
})
