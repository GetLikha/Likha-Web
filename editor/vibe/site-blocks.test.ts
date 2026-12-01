import { describe, expect, it } from '@jest/globals'
import { M2_SITE_BLOCKS } from './site-blocks'
import { validateProject } from './project-format'

describe('M2 site blocks security and structure', () => {
  it('passes strict project validation with zero scripts or unsafe URLs', () => {
    for (const block of M2_SITE_BLOCKS) {
      expect(() => validateProject({ pages: [{ id: block.id, name: block.label, component: block.content }] })).not.toThrow()
      expect(block.content).not.toMatch(/<script/i)
    }
  })

  it('includes accessible contact form validation and honeypot spam trap', () => {
    const form = M2_SITE_BLOCKS.find(b => b.id === 'contact-form')!
    expect(form.content).toContain('type="email"')
    expect(form.content).toContain('required')
    expect(form.content).toContain('name="_gotcha"')
  })
})
