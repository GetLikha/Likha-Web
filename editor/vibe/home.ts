// Likha Web — Copyright (c) 2026 Asensado / Likha. AGPL-3.0-only.
import './home.scss'
import './ui/theme'
import { initHomeInteractions, initHomeThemeSync } from './home-motion'
import { initHomeSmbWidgets } from './home-smb'
import { initCookieConsent } from './ui/cookie-consent'

function bootHome(): void {
  initHomeThemeSync()
  initHomeInteractions()
  initHomeSmbWidgets()
  initCookieConsent()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootHome, { once: true })
} else {
  bootHome()
}
