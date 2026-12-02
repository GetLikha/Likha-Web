import { afterEach, describe, expect, it } from '@jest/globals'
import {
  chapterFromProgress,
  clamp,
  computeScrollProgress,
  computeTiltFromOrientation,
  computeTiltFromPointer,
  initHomeInteractions,
  initHomeThemeSync,
  lerp,
  resolveHomeTheme,
} from './home-motion'

afterEach(() => {
  document.body.innerHTML = ''
  document.head.innerHTML = ''
  delete document.documentElement.dataset.theme
  window.localStorage.clear()
})

describe('home-motion math helpers', () => {
  it('clamps and interpolates values accurately', () => {
    expect(clamp(15, 0, 10)).toBe(10)
    expect(clamp(-5, 0, 10)).toBe(0)
    expect(clamp(4, 0, 10)).toBe(4)
    expect(lerp(0, 10, 0.25)).toBe(2.5)
  })

  it('computes normalized sticky scroll progress', () => {
    expect(computeScrollProgress(200, 2000, 800)).toBe(0)
    expect(computeScrollProgress(-600, 2000, 800)).toBe(0.5)
    expect(computeScrollProgress(-1400, 2000, 800)).toBe(1)
    expect(computeScrollProgress(0, 500, 800)).toBe(0)
  })

  it('maps pointer position to normalized -1..1 tilt vector', () => {
    const rect = { left: 100, top: 50, width: 200, height: 100 }
    expect(computeTiltFromPointer(200, 100, rect)).toEqual({ x: 0, y: 0 })
    expect(computeTiltFromPointer(100, 50, rect)).toEqual({ x: -1, y: -1 })
    expect(computeTiltFromPointer(300, 150, rect)).toEqual({ x: 1, y: 1 })
    expect(computeTiltFromPointer(500, -100, rect)).toEqual({ x: 1, y: -1 })
    expect(computeTiltFromPointer(100, 50, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 })
  })

  it('maps phone gyroscope orientation to normalized -1..1 tilt vector', () => {
    expect(computeTiltFromOrientation(0, 45)).toEqual({ x: 0, y: 0 })
    expect(computeTiltFromOrientation(30, 75)).toEqual({ x: 1, y: 1 })
    expect(computeTiltFromOrientation(-60, 0)).toEqual({ x: -1, y: -1 })
    expect(computeTiltFromOrientation(null, null)).toEqual({ x: 0, y: 0 })
  })

  it('maps scroll progress to chapter index', () => {
    expect(chapterFromProgress(0, 4)).toBe(0)
    expect(chapterFromProgress(0.26, 4)).toBe(1)
    expect(chapterFromProgress(0.6, 4)).toBe(2)
    expect(chapterFromProgress(1, 4)).toBe(3)
    expect(chapterFromProgress(0.5, 1)).toBe(0)
  })
})

describe('initHomeInteractions', () => {
  it('switches story chapters and updates responsive playground controls', () => {
    document.body.innerHTML = `
      <header class="lw-nav"><div class="lw-nav-progress"></div></header>
      <div class="lw-story-track">
        <div class="lw-story-rail-fill"></div>
        <button data-story-step="0" class="is-active" aria-selected="true"></button>
        <button data-story-step="1" aria-selected="false"></button>
        <div data-story-panel="0" class="is-active" aria-hidden="false"></div>
        <div data-story-panel="1" aria-hidden="true"></div>
      </div>
      <button data-device-mode="desktop" data-device-width="1280" aria-pressed="true"></button>
      <button data-device-mode="tablet" data-device-width="768" aria-pressed="false"></button>
      <button data-device-mode="mobile" data-device-width="390" aria-pressed="false"></button>
      <input type="range" min="320" max="1280" value="1280" data-device-slider />
      <span data-device-readout></span>
      <span data-device-columns></span>
      <div data-device-frame></div>
      <div data-reveal></div>
    `

    const cleanup = initHomeInteractions(document)

    // Click chapter 1
    const step1 = document.querySelector<HTMLButtonElement>('[data-story-step="1"]')!
    const panel0 = document.querySelector<HTMLElement>('[data-story-panel="0"]')!
    const panel1 = document.querySelector<HTMLElement>('[data-story-panel="1"]')!
    step1.click()
    expect(step1.classList.contains('is-active')).toBe(true)
    expect(step1.getAttribute('aria-selected')).toBe('true')
    expect(panel0.getAttribute('aria-hidden')).toBe('true')
    expect(panel1.getAttribute('aria-hidden')).toBe('false')

    // Click mobile preset
    const mobileBtn = document.querySelector<HTMLButtonElement>('[data-device-mode="mobile"]')!
    const frame = document.querySelector<HTMLElement>('[data-device-frame]')!
    const readout = document.querySelector<HTMLElement>('[data-device-readout]')!
    const columns = document.querySelector<HTMLElement>('[data-device-columns]')!
    mobileBtn.click()
    expect(frame.dataset.mode).toBe('mobile')
    expect(frame.style.getPropertyValue('--playground-width')).toBe('390px')
    expect(readout.textContent).toBe('390 px')
    expect(columns.textContent).toBe('1 column')

    // Drag slider to tablet width
    const slider = document.querySelector<HTMLInputElement>('[data-device-slider]')!
    slider.value = '760'
    slider.dispatchEvent(new Event('input'))
    expect(frame.dataset.mode).toBe('tablet')
    expect(readout.textContent).toBe('760 px')
    expect(columns.textContent).toBe('2 columns')

    cleanup()
  })
})

describe('initHomeThemeSync', () => {
  it('resolves theme from saved preference or OS preference', () => {
    expect(resolveHomeTheme('light', true)).toBe('light')
    expect(resolveHomeTheme('dark', false)).toBe('dark')
    expect(resolveHomeTheme(null, true)).toBe('dark')
    expect(resolveHomeTheme(null, false)).toBe('light')
    expect(resolveHomeTheme('invalid', true)).toBe('dark')
  })

  it('auto-detects OS light/dark mode, reacts to live OS changes, and supports manual toggle', () => {
    let mediaMatches = false
    const listeners: Array<(event: MediaQueryListEvent) => void> = []
    const originalMatchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: query.includes('dark') ? mediaMatches : false,
      media: query,
      onchange: null,
      addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => { listeners.push(cb) },
      removeEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
        const idx = listeners.indexOf(cb)
        if (idx >= 0) listeners.splice(idx, 1)
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    })) as unknown as typeof window.matchMedia

    try {
      document.head.innerHTML = '<meta name="theme-color" content="#ffffff">'
      document.body.innerHTML = '<button type="button" data-theme-toggle aria-pressed="false"></button>'

      const cleanup = initHomeThemeSync(document)
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!
      const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')!

      // Starts in light mode matching OS
      expect(document.documentElement.dataset.theme).toBe('light')
      expect(meta.content).toBe('#ffffff')
      expect(toggle.getAttribute('aria-pressed')).toBe('false')

      // Live OS change switches to dark mode automatically when no manual preference is saved
      mediaMatches = true
      listeners.forEach(cb => cb({ matches: true } as MediaQueryListEvent))
      expect(document.documentElement.dataset.theme).toBe('dark')
      expect(meta.content).toBe('#050608')
      expect(toggle.getAttribute('aria-pressed')).toBe('true')

      // Clicking manual toggle switches back to light and persists in localStorage
      toggle.click()
      expect(document.documentElement.dataset.theme).toBe('light')
      expect(meta.content).toBe('#ffffff')
      expect(window.localStorage.getItem('silex-vibe-theme')).toBe('light')

      cleanup()
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })
})

import { addDemoBagItem, initHomeSmbWidgets } from './home-smb'
import { initCookieConsent, readCookieConsent } from './ui/cookie-consent'

describe('SMB homepage showcase carousel, interactive mini-storefront, and cookie consent', () => {
  it('increments the interactive mini-storefront shopping bag accurately', () => {
    const next = addDemoBagItem({ count: 1, totalUsd: 28 }, 18)
    expect(next).toEqual({ count: 2, totalUsd: 46 })
  })

  it('wires carousel industry pills, next/prev buttons, and interactive "+ Add" storefront buttons', () => {
    document.body.innerHTML = `
      <button data-carousel-jump="0" class="is-active" aria-pressed="true"></button>
      <button data-carousel-jump="1" aria-pressed="false"></button>
      <button data-carousel-prev></button>
      <button data-carousel-next></button>
      <div data-carousel-track>
        <article data-carousel-slide="0"></article>
        <article data-carousel-slide="1"></article>
      </div>
      <button data-demo-bag><span data-demo-bag-count>1</span><span data-demo-bag-total>28</span></button>
      <button data-demo-add="34" data-demo-name="Canvas Tote">+ Add</button>
      <div data-demo-store-toast></div>
    `

    const cleanup = initHomeSmbWidgets(document)

    document.querySelector<HTMLButtonElement>('[data-carousel-next]')!.click()
    expect(document.querySelector<HTMLButtonElement>('[data-carousel-jump="1"]')!.getAttribute('aria-pressed')).toBe('true')

    document.querySelector<HTMLButtonElement>('[data-demo-add="34"]')!.click()
    expect(document.querySelector<HTMLElement>('[data-demo-bag-count]')!.textContent).toBe('2')
    expect(document.querySelector<HTMLElement>('[data-demo-bag-total]')!.textContent).toBe('62')
    expect(document.querySelector<HTMLElement>('[data-demo-store-toast]')!.textContent).toContain('Canvas Tote')
    cleanup()
  })

  it('mounts a Consent-O-Matic-friendly cookie prompt defaulting optional preferences to OFF', () => {
    document.body.innerHTML = '<button data-open-cookie-settings>Cookie settings</button>'
    const cleanup = initCookieConsent(document)

    const banner = document.getElementById('cookie-consent-banner')!
    expect(banner.getAttribute('role')).toBe('dialog')
    expect(banner.getAttribute('data-cookie-consent')).toBe('banner')
    const prefToggle = banner.querySelector<HTMLInputElement>('[data-cookie-pref-toggle]')!
    expect(prefToggle.checked).toBe(false)

    banner.querySelector<HTMLButtonElement>('[data-consent-action="reject"]')!.click()
    expect(banner.hidden).toBe(true)
    expect(readCookieConsent()?.preferences).toBe(false)
    expect(readCookieConsent()?.analytics).toBe(false)
    cleanup()
  })
})
