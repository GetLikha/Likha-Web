import { describe, expect, it } from '@jest/globals'
import {
  createSupportRef,
  ERROR_CATALOG,
  formatSupportReport,
  inferErrorCode,
  isLikhaErrorCode,
  LikhaError,
  normalizeLikhaError,
  scrubDiagnosticText,
} from './error-codes'

describe('shared error code registry and tech-support diagnostic formatter', () => {
  it('generates valid REF-XXXXXX support IDs and validates registered LW-* codes', () => {
    const ref = createSupportRef()
    expect(ref).toMatch(/^REF-[A-Z0-9]{6}$/)
    expect(isLikhaErrorCode('LW-PUB-403')).toBe(true)
    expect(isLikhaErrorCode('LW-FAKE-999')).toBe(false)
    expect(Object.keys(ERROR_CATALOG).length).toBeGreaterThanOrEqual(25)
  })

  it('infers accurate LW-* codes across auth, project, org, publishing, connector, and AI domains', () => {
    expect(inferErrorCode(401, 'Your session expired. Sign in again.')).toBe('LW-AUTH-101')
    expect(inferErrorCode(429, 'This operation reached its usage limit.')).toBe('LW-AUTH-103')
    expect(inferErrorCode(409, 'The site changed elsewhere.')).toBe('LW-PROJ-201')
    expect(inferErrorCode(400, 'assets/likha-motion.js failed static safety validation.', '/api/projects/x/publish')).toBe('LW-PUB-402')
    expect(inferErrorCode(502, 'Could not reach GitHub API.')).toBe('LW-PUB-403')
    expect(inferErrorCode(400, 'This .penpot file is corrupted.')).toBe('LW-CONN-501')
    expect(inferErrorCode(503, 'This device does not meet Chrome Built-in AI (Gemini Nano) requirements.')).toBe('LW-AI-601')
  })

  it('scrubs API keys, bearer tokens, emails, and invite query params from diagnostic reports', () => {
    const dirty = 'Bearer secretToken123 failed for alice@example.com with sk-proj1234567890 and gho_abcdefgh12345 at /signin?invite=tok123'
    const scrubbed = scrubDiagnosticText(dirty)
    expect(scrubbed).not.toContain('secretToken123')
    expect(scrubbed).not.toContain('alice@example.com')
    expect(scrubbed).not.toContain('sk-proj1234567890')
    expect(scrubbed).not.toContain('gho_abcdefgh12345')
    expect(scrubbed).not.toContain('tok123')
    expect(scrubbed).toContain('[REDACTED]')
    expect(scrubbed).toContain('[REDACTED_KEY]')
    expect(scrubbed).toContain('[REDACTED_EMAIL]')

    const err = new LikhaError('Could not reach GitHub API', 'LW-PUB-403', { refId: 'REF-8F2K9A', httpStatus: 502 })
    const normalized = normalizeLikhaError(err, { surface: 'editor', action: 'Publish', appVersion: '0.2.0-alpha.1', mode: 'simple', theme: 'dark' })
    const report = formatSupportReport(normalized)
    expect(report).toContain('Error Code: LW-PUB-403 (GitHub Publishing)')
    expect(report).toContain('Support Ref: REF-8F2K9A')
    expect(report).toContain('HTTP Status: 502')
    expect(report).toContain('Mode / Theme: simple / dark')
  })
})
