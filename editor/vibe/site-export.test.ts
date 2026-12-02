import { afterEach, expect, it } from '@jest/globals'
import { deserialize, serialize } from 'node:v8'
import grapesjs, { Editor } from 'grapesjs'
import { unzipSync, strFromU8 } from 'fflate'
import { buildSiteArchive } from './site-export'
import { LocalCms } from './cms'
import { LocalStore } from './store'
import { createCafeMenuPreset } from './shared/store-data'
import { ensureSharedLayout, sharedSymbol } from './shared-layout'
import { initialProject, baseCss } from './templates'
import { serializeProject } from './project-format'
Object.assign(globalThis, { structuredClone: (value: unknown) => deserialize(serialize(value)) })
let editor: Editor
afterEach(() => editor?.destroy())
it('exports a standalone CMS website with shared layout, responsive CSS, images and private editable data kept separate', async () => {
  editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
  const cms = new LocalCms(editor)
  editor.loadProjectData(initialProject(true, editor.Parser.parseCss(baseCss)))
  ensureSharedLayout(editor)
  const raster = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aThkAAAAASUVORK5CYII='
  cms.apply({ version: 1, collections: [{ id: 'articles', name: 'Articles', entries: [
    { id: 'story', title: 'Published story', slug: 'published-story', summary: 'A real update', body: 'The article content.', image: raster, published: true },
    { id: 'draft', title: 'Private draft title', slug: 'private-draft', summary: '', body: 'Private draft body', image: '', published: false },
  ] }] })
  cms.insertCollection('articles')
  sharedSymbol(editor, 'header')!.components().at(0).components('Shared brand')
  const files = unzipSync(await buildSiteArchive(editor, 'CMS website'))
  expect(Object.keys(files).sort()).toEqual(['README.txt', '_headers', 'assets/image-1.png', 'cms-articles-published-story.html', 'index.html'].sort())
  const home = strFromU8(files['index.html'])
  const article = strFromU8(files['cms-articles-published-story.html'])
  for (const html of [home, article]) {
    expect(html).toContain('Shared brand')
    expect(html).toContain('Your studio. Made with care.')
    expect(html).toContain('@media')
    expect(html).not.toContain('Private draft title')
    expect(html).not.toContain('data:image/png')
    expect(html).not.toContain('vibe-preview.js')
  }
  expect(home).toContain('href="cms-articles-published-story.html"')
  expect(article).toContain('The article content.')
  expect(article).toContain('src="assets/image-1.png"')
  expect(files['project.silex.json']).toBeUndefined()
  expect(strFromU8(files['_headers'])).toContain('script-src \'none\'')
  const backup = JSON.parse(serializeProject('CMS website', editor.getProjectData()))
  expect(backup.data.vibeCms.collections[0].entries[1].title).toBe('Private draft title')
  expect(backup.data.symbols).toHaveLength(2)
  expect(Array.from(files['assets/image-1.png'].slice(0, 4))).toEqual([137, 80, 78, 71])
})

it('exports static search-index.json, likha-search.js, likha-store.js, and conditional CSP when Search & Storefront are used', async () => {
  editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
  const store = new LocalStore(editor)
  editor.loadProjectData(initialProject(true, editor.Parser.parseCss(baseCss)))
  store.apply(createCafeMenuPreset('PHP'))
  editor.getWrapper()!.append('<div data-likha-search-widget><input type="search" data-likha-search-input></div>')
  editor.getWrapper()!.append(store.renderGridHtml())

  const files = unzipSync(await buildSiteArchive(editor, 'Likha Cafe'))
  expect(files['assets/search-index.json']).toBeDefined()
  expect(files['assets/likha-search.js']).toBeDefined()
  expect(files['assets/likha-store.js']).toBeDefined()

  const headers = strFromU8(files['_headers'])
  expect(headers).toContain('script-src \'self\'')
  expect(headers).toContain('connect-src \'self\'')

  const index = JSON.parse(strFromU8(files['assets/search-index.json'])) as {
    documents: Array<{ kind: string; title: string; url: string }>
    tags: string[]
  }
  expect(index.documents.some(d => d.kind === 'product' && d.title === 'Iced Spanish Latte' && d.url === 'index.html#product-iced-spanish-latte')).toBe(true)
  expect(index.tags).toEqual(expect.arrayContaining(['coffee', 'iced', 'bestseller']))
})
