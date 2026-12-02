// Likha Web — Copyright (c) 2026 Asensado / Likha. AGPL-3.0-only.
import './home.scss'
import './ui/theme'
import { initHomeInteractions, initHomeThemeSync } from './home-motion'

function bootHome(): void {
  initHomeThemeSync()
  initHomeInteractions()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootHome, { once: true })
} else {
  bootHome()
}
