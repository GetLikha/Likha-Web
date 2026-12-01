import { describe, expect, it } from '@jest/globals'
import type { ProjectData } from 'grapesjs'
import { convertSilexV3Project, exportToSilexV3, isSilexV3Project } from './silex-connector'

describe('Suite 1: Silex V3 Bidirectional Connector (v0.1.0)', () => {
  it('round-trips a Likha Web project to Silex V3 and back with token & feature accounting', () => {
    const likhaProject = {
      pages: [
        {
          id: 'home',
          name: 'Home',
          frames: [{
            component: {
              type: 'wrapper',
              components: [{
                tagName: 'section',
                classes: ['likha-hover-lift'],
                components: [{ tagName: 'h1', type: 'text', content: 'Kape & Co.' }],
              }],
            },
          }],
        },
      ],
      styles: [{ selectors: ['h1'], style: { color: 'var(--brand)' } }],
      assets: [{ type: 'image', src: 'https://example.com/coffee.jpg', name: 'coffee.jpg' }],
      vibeTokens: [{ id: 't1', name: '--brand', value: '#ce1126', category: 'color' }],
      vibeCms: { collections: [{ id: 'menu', name: 'Menu', entries: [] }] },
      vibeCustomCss: '.hero { letter-spacing: -0.02em; }',
      vibeCssPlugins: [{ id: 'p1', name: 'Glass', css: '.glass { opacity: 0.9; }' }],
    } as unknown as ProjectData

    const exported = exportToSilexV3('Kape & Co.', likhaProject)
    expect(exported.filename).toBe('kape-co.silex-v3.website.json')
    expect(isSilexV3Project(exported.payload)).toBe(true)
    expect(exported.payload.vibeCms).toBeUndefined()
    expect(exported.payload.vibeTokens).toBeUndefined()

    // Warnings transparently account for every Likha-only feature
    expect(exported.warnings.some(w => /design token/i.test(w))).toBe(true)
    expect(exported.warnings.some(w => /CMS collection/i.test(w))).toBe(true)
    expect(exported.warnings.some(w => /Custom CSS/i.test(w))).toBe(true)
    expect(exported.warnings.some(w => /CSS plugin/i.test(w))).toBe(true)
    expect(exported.warnings.some(w => /motion\/hover/i.test(w))).toBe(true)

    // Re-importing the exported Silex V3 file succeeds cleanly
    const reimported = convertSilexV3Project(exported.payload, 'Kape & Co.')
    expect(reimported.data.pages).toHaveLength(1)
    const styles = reimported.data.styles as Array<{ selectors?: string[]; style?: Record<string, string> }>
    expect(styles.some(s => s.selectors?.includes(':root') && s.style?.['--brand'] === '#ce1126')).toBe(true)
  })

  it('rejects exporting an empty project', () => {
    expect(() => exportToSilexV3('Empty', { pages: [] } as unknown as ProjectData)).toThrow(/empty/i)
  })
})
