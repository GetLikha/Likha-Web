/**
 * @fileoverview Non-invasive, privacy-first Cookie Preferences prompt.
 *
 * Design invariants:
 * - Strictly Necessary cookies are always enabled; optional preferences default
 *   to OFF (`preferences: false`).
 * - Likha Web collects zero analytics and zero marketing/tracking cookies.
 * - Uses standard semantic attributes (`id="cookie-consent-banner"`,
 *   `role="dialog"`, `data-cookie-consent`, `data-consent-action="reject" |
 *   "accept" | "save"`, `data-consent-category`) so automated consent extensions
 *   such as Consent-O-Matic detect and interact with it reliably.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export interface CookieConsentState {
  version: 1
  necessary: true
  preferences: boolean
  analytics: false
  decidedAt: string
}

export const COOKIE_CONSENT_STORAGE_KEY = 'likha-cookie-consent-v1'

/** Returns default privacy-first consent state (all optional toggles OFF). */
export function defaultCookieConsent(): CookieConsentState {
  return {
    version: 1,
    necessary: true,
    preferences: false,
    analytics: false,
    decidedAt: '',
  }
}

/** Reads persisted cookie consent choice, or returns `null` if undecided. */
export function readCookieConsent(storage?: Pick<Storage, 'getItem'>): CookieConsentState | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    const raw = store?.getItem(COOKIE_CONSENT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>
    if (!parsed || parsed.version !== 1 || typeof parsed.preferences !== 'boolean') return null
    return {
      version: 1,
      necessary: true,
      preferences: parsed.preferences,
      analytics: false,
      decidedAt: typeof parsed.decidedAt === 'string' ? parsed.decidedAt : '',
    }
  } catch {
    return null
  }
}

/** Persists the user's cookie consent choice locally (analytics always false). */
export function saveCookieConsent(
  preferences: boolean,
  storage?: Pick<Storage, 'setItem'>,
): CookieConsentState {
  const next: CookieConsentState = {
    version: 1,
    necessary: true,
    preferences: Boolean(preferences),
    analytics: false,
    decidedAt: new Date().toISOString(),
  }
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    store?.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
  return next
}

/**
 * Mounts the non-invasive cookie banner if no decision has been recorded yet,
 * and binds any `[data-open-cookie-settings]` buttons (such as in the footer)
 * so visitors can revisit preferences anytime.
 */
export function initCookieConsent(doc: Document = document): () => void {
  const cleanups: Array<() => void> = []
  let banner = doc.getElementById('cookie-consent-banner')

  const ensureBanner = (): HTMLElement => {
    if (banner) return banner
    const el = doc.createElement('aside')
    el.id = 'cookie-consent-banner'
    el.className = 'lw-cookie-banner'
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-label', 'Cookie preferences')
    el.setAttribute('aria-live', 'polite')
    el.setAttribute('data-cookie-consent', 'banner')
    el.innerHTML = `
      <div class="lw-cookie-head">
        <strong>Cookies &amp; Privacy</strong>
        <span class="lw-cookie-zero">Zero analytics</span>
      </div>
      <p class="lw-cookie-copy">
        Likha Web never tracks you or runs analytics. Only strictly necessary cookies are active by default.
        <a href="/privacy">Privacy &amp; Cookies Policy</a>
      </p>
      <div class="lw-cookie-toggles">
        <label class="lw-cookie-row" data-consent-category="necessary">
          <input type="checkbox" checked disabled aria-label="Strictly necessary cookies (always active)">
          <span><strong>Strictly necessary</strong> <small>Session sign-in, security &amp; saved choice</small></span>
        </label>
        <label class="lw-cookie-row" data-consent-category="preferences">
          <input type="checkbox" data-cookie-pref-toggle aria-label="Optional display preferences">
          <span><strong>Optional preferences</strong> <small>Remember manual theme &amp; currency picks (off by default)</small></span>
        </label>
      </div>
      <div class="lw-cookie-actions">
        <button type="button" class="lw-cookie-btn lw-cookie-reject" data-consent-action="reject">Essential only</button>
        <button type="button" class="lw-cookie-btn lw-cookie-save" data-consent-action="save">Save choices</button>
        <button type="button" class="lw-cookie-btn lw-cookie-accept" data-consent-action="accept">Accept all</button>
      </div>
    `
    doc.body.appendChild(el)
    banner = el

    const prefInput = el.querySelector<HTMLInputElement>('[data-cookie-pref-toggle]')
    const close = () => { el.hidden = true }

    const onReject = () => {
      if (prefInput) prefInput.checked = false
      saveCookieConsent(false)
      close()
    }
    const onSave = () => {
      saveCookieConsent(Boolean(prefInput?.checked))
      close()
    }
    const onAccept = () => {
      if (prefInput) prefInput.checked = true
      saveCookieConsent(true)
      close()
    }

    const rejectBtn = el.querySelector<HTMLButtonElement>('[data-consent-action="reject"]')
    const saveBtn = el.querySelector<HTMLButtonElement>('[data-consent-action="save"]')
    const acceptBtn = el.querySelector<HTMLButtonElement>('[data-consent-action="accept"]')
    rejectBtn?.addEventListener('click', onReject)
    saveBtn?.addEventListener('click', onSave)
    acceptBtn?.addEventListener('click', onAccept)
    cleanups.push(() => {
      rejectBtn?.removeEventListener('click', onReject)
      saveBtn?.removeEventListener('click', onSave)
      acceptBtn?.removeEventListener('click', onAccept)
    })
    return el
  }

  const existing = readCookieConsent()
  if (!existing) {
    ensureBanner()
  }

  const reopeners = Array.from(doc.querySelectorAll<HTMLElement>('[data-open-cookie-settings]'))
  for (const btn of reopeners) {
    const onOpen = (ev: Event) => {
      ev.preventDefault()
      const el = ensureBanner()
      const current = readCookieConsent() ?? defaultCookieConsent()
      const prefInput = el.querySelector<HTMLInputElement>('[data-cookie-pref-toggle]')
      if (prefInput) prefInput.checked = current.preferences
      el.hidden = false
      el.querySelector<HTMLButtonElement>('[data-consent-action="reject"]')?.focus()
    }
    btn.addEventListener('click', onOpen)
    cleanups.push(() => btn.removeEventListener('click', onOpen))
  }

  return () => {
    cleanups.forEach(fn => fn())
  }
}
