import { describe, expect, it } from '@jest/globals'
import { LIKHA_PLUGIN_CATALOG } from '../plugin-host'
import { createPluginIconBadge, PLUGIN_ICONS } from './plugin-icons'

describe('plugin-icons', () => {
  it('provides a legal inline SVG emblem for every catalog plugin', () => {
    for (const manifest of LIKHA_PLUGIN_CATALOG) {
      const spec = PLUGIN_ICONS[manifest.id]
      expect(spec).toBeDefined()
      expect(spec.label.length).toBeGreaterThan(3)
      expect(spec.svg).toContain('<svg')
      expect(spec.svg).toContain('</svg>')
      expect(spec.svg).not.toMatch(/https?:\/\//i)

      const badge = createPluginIconBadge(manifest.id, 'md')
      expect(badge.getAttribute('role')).toBe('img')
      expect(badge.getAttribute('aria-label')).toBe(spec.label)
      expect(badge.querySelector('svg')).not.toBeNull()
    }
  })
})
