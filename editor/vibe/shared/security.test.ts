import { describe, expect, it } from '@jest/globals'
import { isPrivateHost, safeUrl, UNSAFE_CSS_RE } from './security'

describe('shared security primitives (M4.2 hardening)', () => {
  it('blocks data:image/svg+xml and data:application/ in CSS url()', () => {
    expect(UNSAFE_CSS_RE.test('background: url("data:image/svg+xml;base64,PHN2Zz4=")'))
      .toBe(true)
    expect(UNSAFE_CSS_RE.test('background: url(data:application/javascript,alert(1))'))
      .toBe(true)
    expect(UNSAFE_CSS_RE.test('background: #ce1126; border-radius: 12px;'))
      .toBe(false)
  })

  it('rejects ASCII control characters in URLs (e.g. tab-obfuscated javascript:)', () => {
    expect(safeUrl('java\tscript:alert(1)')).toBe(false)
    expect(safeUrl('https://getlikha.com/test\nheader')).toBe(false)
    expect(safeUrl('https://getlikha.com/ok')).toBe(true)
  })

  it('flags loopback, RFC1918, link-local, and raw IPv4 addresses as private hosts', () => {
    expect(isPrivateHost('localhost')).toBe(true)
    expect(isPrivateHost('127.0.0.1')).toBe(true)
    expect(isPrivateHost('10.0.0.5')).toBe(true)
    expect(isPrivateHost('192.168.1.10')).toBe(true)
    expect(isPrivateHost('169.254.169.254')).toBe(true)
    expect(isPrivateHost('8.8.8.8')).toBe(true)
    expect(isPrivateHost('cafe.getlikha.com')).toBe(false)
  })
})
