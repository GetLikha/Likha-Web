import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { addRemoteImageAsset, findAssetUsage, formatAssetUsageSummary } from './asset-manager'

let editor: Editor
afterEach(() => { editor?.destroy() })

describe('asset manager usage detection and remote URLs', () => {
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
})
