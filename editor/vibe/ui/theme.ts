// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import './theme.scss'
export function setTheme(theme: 'light' | 'dark') {
  document.documentElement.dataset.theme = theme
  try { localStorage.setItem('silex-vibe-theme', theme) } catch { /* appearance works without preference storage */ }
}
export function applyTheme() {
  let preference: string | null = null
  try { preference = localStorage.getItem('silex-vibe-theme') } catch { /* storage is optional */ }
  document.documentElement.dataset.theme = preference === 'light' || preference === 'dark' ? preference : matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'
}
applyTheme()
window.addEventListener('storage', event => { if (event.key === 'silex-vibe-theme') applyTheme() })
