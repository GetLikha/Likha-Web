/**
 * @fileoverview Shared browser UI helper for rendering user-friendly errors
 * paired with a monospace `LW-*` error code pill and a one-click
 * "Copy details" tech-support diagnostic button.
 *
 * Used across all five browser surfaces (`editor`, `dashboard`, `plugins`,
 * `signin`, `admin`) so error presentation and secret-scrubbed support reports
 * stay consistent with zero duplicated DOM code.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import {
  formatSupportReport,
  LikhaErrorDetails,
  LikhaSurface,
  normalizeLikhaError,
} from '../shared/error-codes'
import { element } from '../shared/dom'

declare const SILEX_VERSION_ENV: string | undefined

function currentAppVersion(): string {
  try {
    return typeof SILEX_VERSION_ENV === 'string' && SILEX_VERSION_ENV ? SILEX_VERSION_ENV : '0.2.0-alpha.1'
  } catch {
    return '0.2.0-alpha.1'
  }
}

function browserSummary(): string {
  if (typeof navigator === 'undefined') return 'unknown'
  const ua = navigator.userAgent || ''
  const match = /(Edg|Chrome|Firefox|Safari)\/(\d+)/.exec(ua)
  const platform = navigator.platform || ''
  return match ? `${match[1]} ${match[2]}${platform ? ` (${platform})` : ''}` : ua.slice(0, 60)
}

/**
 * Renders a normalized error message, its `LW-*` code + `REF-*` pill, and a
 * one-click "Copy details" button into `container`, returning the structured
 * `LikhaErrorDetails` for callers that also want to log or inspect it.
 */
export function renderErrorWithSupport(
  container: HTMLElement,
  error: unknown,
  context: { surface: LikhaSurface; action?: string },
): LikhaErrorDetails {
  const details = normalizeLikhaError(error, {
    surface: context.surface,
    action: context.action,
    appVersion: currentAppVersion(),
    mode: typeof document !== 'undefined' ? document.body?.dataset?.mode : undefined,
    theme: typeof document !== 'undefined' ? document.documentElement?.dataset?.theme : undefined,
    browser: browserSummary(),
  })
  const reportText = formatSupportReport(details)

  const wrap = element('span', undefined, 'likha-err-wrap')
  const msg = element('span', details.message, 'likha-err-msg')
  const codePill = element('code', `${details.errorCode} · ${details.refId}`, 'likha-err-code')
  codePill.title = details.hint

  const copyBtn = element('button', 'Copy details', 'likha-err-copy')
  copyBtn.type = 'button'
  copyBtn.setAttribute('aria-label', `Copy diagnostic details for ${details.errorCode}`)
  copyBtn.onclick = () => {
    void (async () => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(reportText)
          copyBtn.textContent = 'Copied!'
          setTimeout(() => { copyBtn.textContent = 'Copy details' }, 2200)
          return
        }
      } catch {
        // Fall through to manual copy fallback below when clipboard permission is denied.
      }
      window.prompt('Copy these support diagnostics:', reportText)
    })()
  }

  wrap.append(msg, codePill, copyBtn)
  container.replaceChildren(wrap)
  return details
}
