import { describe, expect, it, jest } from '@jest/globals'
import { LikhaError } from '../shared/error-codes'
import { renderErrorWithSupport } from './error-banner'

describe('error-banner UI component', () => {
  it('renders error message, LW-* code pill, and copies scrubbed diagnostics on click', async () => {
    const container = document.createElement('p')
    const writeText = jest.fn(async (_text: string) => undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const err = new LikhaError('Failed for alice@example.com with sk-secret1234567890', 'LW-AI-603', {
      refId: 'REF-4B7C2D',
      httpStatus: 502,
    })

    const details = renderErrorWithSupport(container, err, { surface: 'editor', action: 'AI Prompt' })
    expect(details.errorCode).toBe('LW-AI-603')
    expect(container.querySelector('.likha-err-code')?.textContent).toBe('LW-AI-603 · REF-4B7C2D')
    expect(container.textContent).not.toContain('alice@example.com')
    expect(container.textContent).not.toContain('sk-secret1234567890')

    const copyBtn = container.querySelector<HTMLButtonElement>('.likha-err-copy')!
    copyBtn.click()
    await Promise.resolve()

    expect(writeText).toHaveBeenCalledTimes(1)
    const copied = writeText.mock.calls[0][0]
    expect(copied).toContain('Error Code: LW-AI-603')
    expect(copied).toContain('Support Ref: REF-4B7C2D')
    expect(copied).toContain('Surface: editor (AI Prompt)')
    expect(copied).not.toContain('sk-secret1234567890')
  })
})
