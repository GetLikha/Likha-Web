import { describe, expect, it } from '@jest/globals'
import type { ProjectData } from 'grapesjs'
import { exportToGrapesJS, importFromGrapesJS } from './grapesjs-connector'

describe('Suite 2: GrapesJS Bidirectional Connector (v0.1.0)', () => {
  it('sanitizes executable tags, event handlers, unsafe URLs, and deduplicates page IDs on import', () => {
    const untrusted = {
      pages: [
        {
          id: 'dup',
          name: 'Landing',
          frames: [{
            component: {
              type: 'wrapper',
              components: [
                { tagName: 'script', content: 'alert(1)' },
                { tagName: 'a', attributes: { href: 'javascript:alert(1)', onclick: 'evil()' }, content: 'Click' },
                { tagName: 'iframe', attributes: { src: 'http://127.0.0.1/admin' } },
                { tagName: 'h1', type: 'text', content: 'Safe Heading' },
              ],
            },
          }],
        },
        { id: 'dup', name: 'About', frames: [{ component: { type: 'wrapper', components: [] } }] },
      ],
      styles: [{ selectors: ['body'], style: { background: 'url(javascript:alert(1))', color: '#111' } }],
      assets: ['javascript:alert(1)', 'https://example.com/ok.png'],
    }

    const res = importFromGrapesJS(untrusted, 'Grapes Import')
    expect(res.data.pages).toHaveLength(2)
    expect(res.data.pages[0].id).toBe('dup')
    expect(res.data.pages[1].id).toBe('dup-2')
    expect(res.data.assets).toEqual(['https://example.com/ok.png'])
    expect(res.warnings.length).toBeGreaterThanOrEqual(2)
  })

  it('exports portable GrapesJS JSON with token inlining and explicit compatibility accounting', () => {
    const likha = {
      pages: [{ id: 'home', name: 'Home', frames: [{ component: { type: 'wrapper', components: [] } }] }],
      styles: [],
      assets: [],
      vibeTokens: [{ id: 't1', name: 'gold', value: '#fbd116', category: 'color' }],
      vibeCms: { collections: [{ id: 'posts', name: 'Posts', entries: [] }] },
      vibeCustomCss: '.btn { border-radius: 999px; }',
      vibeBreakpoints: [{ id: 'xl', name: 'Wide', width: '1440px', widthMedia: '1440px' }],
    } as unknown as ProjectData

    const exported = exportToGrapesJS('Studio Site', likha)
    expect(exported.filename).toBe('studio-site.grapesjs.json')
    expect((exported.payload as Record<string, unknown>).vibeCms).toBeUndefined()
    expect(exported.report.translated).toHaveLength(1)
    expect(exported.report.omitted).toHaveLength(3)
    expect(exported.report.warnings).toHaveLength(3)
  })
})
