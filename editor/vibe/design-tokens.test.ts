import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { DesignTokenManager, buildTokensCss, normalizeTokenName, validateTokenValue } from './design-tokens'

let editor: Editor
afterEach(() => { editor?.destroy() })

describe('global design tokens', () => {
  it('normalizes token names and rejects unsafe CSS values', () => {
    expect(normalizeTokenName('Brand Primary')).toBe('--brand-primary')
    expect(normalizeTokenName('--accent-2')).toBe('--accent-2')
    expect(() => normalizeTokenName('123-bad')).toThrow()
    expect(() => validateTokenValue('')).toThrow()
    expect(() => validateTokenValue('red; } body { display: none')).toThrow()
    expect(() => validateTokenValue('url(javascript:alert(1))')).toThrow()
  })

  it('persists tokens in project data and generates clean :root CSS', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    const mgr = new DesignTokenManager(editor)
    expect(mgr.list().length).toBeGreaterThanOrEqual(6)

    mgr.upsert({ name: 'brand-gold', label: 'Likha Gold', kind: 'color', value: '#fbd116' })
    expect(mgr.toCss()).toContain('--brand-gold:#fbd116;')

    const saved = editor.getProjectData() as Record<string, unknown>
    expect(Array.isArray(saved.vibeTokens)).toBe(true)

    mgr.remove('--brand-gold')
    expect(mgr.toCss()).not.toContain('--brand-gold')

    editor.loadProjectData(saved)
    expect(mgr.toCss()).toContain('--brand-gold:#fbd116;')
    expect(buildTokensCss(mgr.list())).toMatch(/^:root\{.*\}$/)
  })
})
