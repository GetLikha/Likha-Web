import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import {
  addRemoteImageAsset,
  extractUploadFiles,
  findAssetUsage,
  formatAssetUsageSummary,
  inferImageMimeType,
  uploadImageAssets,
} from './asset-manager'

const TINY_PNG_BYTES = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
  0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137,
])

let editor: Editor
afterEach(() => { editor?.destroy() })

describe('asset manager usage detection, remote URLs, and file uploads', () => {
  it('detects asset usage across pages and CSS rules before deletion', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    const imgUrl = 'https://example.com/photo.jpg'
    const unusedUrl = 'https://example.com/unused.jpg'
    editor.setComponents(`<main><img src="${imgUrl}" alt="Photo"></main>`)
    editor.Css.setRule('.hero', { 'background-image': `url("${imgUrl}")` })

    const used = findAssetUsage(editor, imgUrl)
    expect(used.count).toBeGreaterThanOrEqual(2)
    expect(used.pages).toHaveLength(1)
    expect(used.cssRules).toBe(1)
    expect(formatAssetUsageSummary(used)).toContain('1 page')
    expect(formatAssetUsageSummary(used)).toContain('1 style')

    const unused = findAssetUsage(editor, unusedUrl)
    expect(unused.count).toBe(0)
    expect(formatAssetUsageSummary(unused)).toBe('Unused')
  })

  it('validates remote image URLs and requires HTTPS', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    expect(() => addRemoteImageAsset(editor, 'javascript:alert(1)')).toThrow()
    expect(() => addRemoteImageAsset(editor, 'http://example.com/a.png')).toThrow(/HTTPS/i)
    expect(addRemoteImageAsset(editor, 'https://example.com/banner.webp')).toBe('https://example.com/banner.webp')
    expect(editor.Assets.getAll()).toHaveLength(1)
  })

  it('extracts files from both drag-and-drop and click-to-upload events and infers MIME types', () => {
    const png = new File([TINY_PNG_BYTES], 'hero.png', { type: 'image/png' })
    const droppedNoMime = new File([TINY_PNG_BYTES], 'photo.JPG', { type: '' })
    const svg = new File(['<svg></svg>'], 'evil.svg', { type: 'image/svg+xml' })

    expect(extractUploadFiles({ dataTransfer: { files: [png] } })).toEqual([png])
    expect(extractUploadFiles({ target: { files: [droppedNoMime] } })).toEqual([droppedNoMime])
    expect(inferImageMimeType(png)).toBe('image/png')
    expect(inferImageMimeType(droppedNoMime)).toBe('image/jpeg')
    expect(inferImageMimeType(svg)).toBeNull()
  })

  it('uploads valid raster images via click or drop and rejects unsafe/oversized files', async () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    const png = new File([TINY_PNG_BYTES], 'latte.png', { type: 'image/png' })
    const noMimeWebp = new File([TINY_PNG_BYTES], 'banner.webp', { type: '' })

    let changedCount = 0
    const added = await uploadImageAssets(editor, [png, noMimeWebp], {
      decodeImage: async () => ({ width: 800, height: 600 }),
      onChanged: () => { changedCount++ },
    })

    expect(added).toHaveLength(2)
    expect(added[0].src.startsWith('data:image/png;base64,')).toBe(true)
    expect(added[1].src.startsWith('data:image/webp;base64,')).toBe(true)
    expect(editor.Assets.getAll()).toHaveLength(2)
    expect(changedCount).toBe(1)

    // Reject SVG and oversized pixel dimensions cleanly
    const svg = new File(['<svg><script>alert(1)</script></svg>'], 'xss.svg', { type: 'image/svg+xml' })
    const errors: unknown[] = []
    await uploadImageAssets(editor, [svg], {
      decodeImage: async () => ({ width: 100, height: 100 }),
      onError: err => { errors.push(err) },
    })
    expect(errors).toHaveLength(1)
    expect(String(errors[0])).toMatch(/PNG, JPEG, WebP or GIF/i)

    await expect(
      uploadImageAssets(editor, [png], { decodeImage: async () => ({ width: 10000, height: 5000 }) }),
    ).rejects.toThrow(/24 megapixel/i)
  })
})
