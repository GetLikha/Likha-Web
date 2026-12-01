// Likha Web — Copyright (c) 2026 Asensado / Likha. AGPL-3.0-only.
import './home.scss'
import './ui/theme'
import { initHomeInteractions } from './home-motion'

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { initHomeInteractions() }, { once: true })
} else {
  initHomeInteractions()
}
