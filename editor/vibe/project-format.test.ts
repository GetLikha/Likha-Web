import { describe, expect, it } from '@jest/globals'
import { htmlDocument, pageFilename, parseProject, safeUrl, serializeProject } from './project-format'
const data = { pages: [{ id: 'home', component: '<main><h1>Hello</h1></main>' }], styles: [] }
const file = (project: unknown) => JSON.stringify({ format: 'silex-vibe', version: 1, name: 'Test site', data: project })
describe('portable project security boundary', () => {
  it('round-trips editable data without changing it and stays backward-compatible with silex-vibe files', () => {
    const serialized = serializeProject('Example', data)
    expect(JSON.parse(serialized).format).toBe('likha-web')
    expect(parseProject(serialized).data).toEqual(data)
    expect(parseProject(file(data)).data).toEqual(data)
  })
  it.each([
    { pages: [{ component: '<img src=x onerror="alert(1)">' }] },
    { pages: [{ component: '<script>parent.localStorage.clear()</script>' }] },
    { pages: [{ component: { tagName: 'iframe', attributes: { srcdoc: '<script>x</script>' } } }] },
    { pages: [{ component: { tagName: 'a', attributes: { href: 'java\nscript:alert(1)' } } }] },
    { pages: [{ component: { type: 'default', script: 'parent.alert(1)' } }] },
    { pages: [{ frames: [{ head: [{ tag: 'script' }] }] }] },
    { pages: [{ component: '<svg onload="alert(1)"></svg>' }] },
    { pages: [{ component: { tagName: 'img', src: 'data:image/svg+xml,<svg onload=alert(1)>' } }] },
    { pages: [{ component: { attributes: { srcset: 'javascript:alert(1)' } } }] },
    { pages: [{ component: '<p>Hi</p>' }], styles: [{ selectors: ['a'], style: { 'background-image': 'url("javascript:alert(1)")' } }] },
  ])('rejects executable import data before the editor sees it: %j', project => {
    expect(() => parseProject(file(project))).toThrow()
  })
  it('rejects prototype pollution keys', () => {
    expect(() => parseProject('{"format":"silex-vibe","version":1,"name":"x","data":{"pages":[{"__proto__":{"polluted":true}}]}}')).toThrow()
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
  })
  it('rejects unsupported schemas and empty projects', () => {
    expect(() => parseProject(file({ pages: [] }))).toThrow()
    expect(() => parseProject(JSON.stringify({ format: 'silex-vibe', version: 2, name: 'x', data }))).toThrow()
  })
  it('limits nesting and input size', () => {
    let nested: unknown = 'x'
    for (let i = 0; i < 80; i++) nested = { child: nested }
    expect(() => parseProject(file({ pages: [nested] }))).toThrow()
    expect(() => parseProject(' '.repeat(8 * 1024 * 1024 + 1))).toThrow()
  })
  it('accepts relative links and raster assets, rejects executable URLs', () => {
    expect(safeUrl('contact.html')).toBe(true)
    expect(safeUrl('#work')).toBe(true)
    expect(safeUrl('mailto:hello@example.com')).toBe(true)
    expect(safeUrl('data:image/png;base64,aGVsbG8=')).toBe(true)
    expect(safeUrl('javascript:alert(1)')).toBe(false)
    expect(safeUrl('data:text/html,<script>x</script>')).toBe(false)
  })
  it('escapes metadata and closing style tags in independent output', () => {
    const html = htmlDocument('<script>oops</script>', '<body><h1>Hello</h1></body>', 'a{content:"</style><script>x</script>"}')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('</style><script>')
    expect(html).toContain('name="viewport"')
    expect(pageFilename('../../etc/password', 0)).toBe('index.html')
    expect(pageFilename('../../etc/password', 1)).not.toContain('/')
  })
})
