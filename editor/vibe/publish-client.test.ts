import { zipSync, strToU8 } from 'fflate'
import { zipBytesToPublishFiles } from './publish-client'

describe('Direct Publishing client utilities', () => {
  test('unpacks a static site ZIP archive into UTF-8 text and base64 binary publish entries', async () => {
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
    const archive = zipSync({
      'index.html': strToU8('<!doctype html><html><body><h1>Hello</h1></body></html>'),
      '_headers': strToU8('/*\n  X-Content-Type-Options: nosniff\n'),
      'assets/image-1.png': pngBytes,
    })

    const files = await zipBytesToPublishFiles(archive)
    expect(files['index.html']).toEqual({
      content: '<!doctype html><html><body><h1>Hello</h1></body></html>',
      encoding: 'utf-8',
    })
    expect(files['_headers']?.encoding).toBe('utf-8')
    expect(files['assets/image-1.png']?.encoding).toBe('base64')
    expect(atob(files['assets/image-1.png']!.content)).toBe(String.fromCharCode(...pngBytes))
  })
})
