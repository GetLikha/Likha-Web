import { describe, expect, it } from '@jest/globals'
import { strToU8, zipSync } from 'fflate'
import { importFromPenpot } from './penpot-connector'

const TINY_PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
  0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137,
])

function samplePenpotDoc() {
  return {
    name: 'Likha Landing Kit',
    colors: {
      c1: { name: 'Likha Crimson', color: '#ce1126' },
      c2: { name: 'Unsafe', color: 'expression(alert(1))' },
    },
    pagesIndex: {
      p1: {
        id: 'p1',
        name: 'Home Artboard',
        objects: {
          '00000000-0000-0000-0000-000000000000': { id: '00000000-0000-0000-0000-000000000000', shapes: ['frame-1'] },
          'frame-1': {
            id: 'frame-1',
            type: 'frame',
            name: 'Hero Section',
            layout: 'flex',
            layoutFlexDir: 'column',
            layoutGap: { rowGap: 16 },
            layoutPadding: { p1: 32, p2: 24, p3: 32, p4: 24 },
            fills: [{ fillColor: '#050608' }],
            shapes: ['text-1', 'img-1', 'vec-1'],
          },
          'text-1': {
            id: 'text-1',
            type: 'text',
            content: {
              children: [{
                textAlign: 'center',
                children: [{ text: 'Design the web.', fontSize: 42, fontWeight: '700', fills: [{ fillColor: '#ffffff' }] }],
              }],
            },
          },
          'img-1': { id: 'img-1', type: 'image', name: 'hero-photo', metadata: { id: 'media-1', mtype: 'image/png' } },
          'vec-1': { id: 'vec-1', type: 'path', name: 'Decorative Curve' },
        },
      },
    },
  }
}

describe('Suite 3: Penpot Importer Connector (v0.1.0)', () => {
  it('imports a .penpot ZIP archive with Flex layout, semantic text, embedded raster media, tokens, and vector warnings', () => {
    const archive = zipSync({
      'files/design.json': strToU8(JSON.stringify(samplePenpotDoc())),
      'objects/media-1.png': TINY_PNG,
    })

    const res = importFromPenpot(archive)
    expect(res.name).toBe('Likha Landing Kit')
    expect(res.stats.pages).toBe(1)
    expect(res.stats.tokens).toBe(1)
    expect(res.data.assets).toHaveLength(1)
    expect(res.warnings.some(w => /vector path/i.test(w))).toBe(true)

    const json = JSON.stringify(res.data)
    expect(json).toContain('Design the web.')
    expect(json).toContain('"display":"flex"')
    expect(json).toContain('data:image/png;base64,')
    expect(json).toContain('--penpot-likha-crimson')
    expect(json).not.toContain('expression(alert(1))')
  })

  it('rejects empty Penpot documents and corrupted .penpot ZIP archives cleanly', () => {
    expect(() => importFromPenpot({ name: 'Empty' })).toThrow(/no pages/i)
    expect(() => importFromPenpot(new Uint8Array(0))).toThrow(/empty/i)
    expect(() => importFromPenpot(new Uint8Array([1, 2, 3, 4]))).toThrow(/corrupted|valid ZIP/i)
  })
})
