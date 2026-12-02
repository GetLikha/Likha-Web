/**
 * @fileoverview Recognizable, legally clean SVG emblems for official Likha Web plugins.
 *
 * Attribution & licensing:
 * - `silex-connector`: Adapted from the upstream Silex Labs pictogram
 *   (`logos/logo_by_ceubri/picto-silex.svg`, AGPL-3.0-only, Silex Labs / ceubri).
 * - `grapesjs-connector`, `penpot-connector`, `ai-connector`, `search-connector`,
 *   `store-connector`: Original geometric SVG marks authored for Likha Web
 *   (no third-party trademarked wordmarks, no external network requests).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { LikhaPluginId } from '../plugin-host'

export interface PluginIconSpec {
  readonly label: string
  readonly accent: string
  readonly svg: string
}

export const PLUGIN_ICONS: Record<LikhaPluginId, PluginIconSpec> = {
  'search-connector': {
    label: 'Client-Side Site Search icon',
    accent: '#2970ff',
    svg: `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true" focusable="false">
      <rect width="36" height="36" rx="10" fill="#0038a8"/>
      <circle cx="16.5" cy="16.5" r="7.5" stroke="#fff" stroke-width="2.4"/>
      <path d="M22.2 22.2 27.5 27.5" stroke="#fbd116" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M14.8 13.5v6M18.2 13.5v6M13.5 15.2h6M13.5 18h6" stroke="#9ec0ff" stroke-width="1.35" stroke-linecap="round"/>
    </svg>`,
  },
  'store-connector': {
    label: 'Zero-Backend Storefront icon',
    accent: '#059669',
    svg: `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true" focusable="false">
      <rect width="36" height="36" rx="10" fill="#065f46"/>
      <path d="M10.5 14.5h15l-1.2 12.2a2 2 0 0 1-2 1.8h-8.6a2 2 0 0 1-2-1.8L10.5 14.5Z" fill="#10b981" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M14 14.5v-2a4 4 0 0 1 8 0v2" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
      <circle cx="23.5" cy="23.5" r="3.5" fill="#fbd116"/>
    </svg>`,
  },
  'ai-connector': {
    label: 'AI Website Assistant icon',
    accent: '#6366f1',
    svg: `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="likha-ai-bg" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#0038a8"/>
          <stop offset="55%" stop-color="#4f46e5"/>
          <stop offset="100%" stop-color="#0ea5e9"/>
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#likha-ai-bg)"/>
      <path d="M17.5 8.5 19.9 15.1 26.5 17.5 19.9 19.9 17.5 26.5 15.1 19.9 8.5 17.5 15.1 15.1 17.5 8.5Z" fill="#fff"/>
      <path d="M26.5 9.5 27.4 11.8 29.7 12.7 27.4 13.6 26.5 15.9 25.6 13.6 23.3 12.7 25.6 11.8 26.5 9.5Z" fill="#fbd116"/>
    </svg>`,
  },
  'silex-connector': {
    label: 'Silex V3 Connector icon',
    accent: '#8873fe',
    svg: `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="likha-silex-clip"><rect x="7" y="7" width="22" height="22" rx="1.5"/></clipPath>
      </defs>
      <rect width="36" height="36" rx="10" fill="#181b24"/>
      <g clip-path="url(#likha-silex-clip)">
        <rect x="7" y="7" width="22" height="22" fill="#56e3ff"/>
        <circle cx="29" cy="24" r="20" fill="#8873fe"/>
        <circle cx="29" cy="18" r="15.5" fill="#ff557a"/>
        <circle cx="29" cy="13" r="11.5" fill="#ffac54"/>
      </g>
      <rect x="7" y="7" width="22" height="22" stroke="#e2e8f0" stroke-width="1.2"/>
      <rect x="5.2" y="5.2" width="3.8" height="3.8" rx="0.6" fill="#fff" stroke="#181b24" stroke-width="1"/>
      <rect x="27" y="5.2" width="3.8" height="3.8" rx="0.6" fill="#fff" stroke="#181b24" stroke-width="1"/>
      <rect x="5.2" y="27" width="3.8" height="3.8" rx="0.6" fill="#fff" stroke="#181b24" stroke-width="1"/>
      <rect x="27" y="27" width="3.8" height="3.8" rx="0.6" fill="#fff" stroke="#181b24" stroke-width="1"/>
    </svg>`,
  },
  'grapesjs-connector': {
    label: 'GrapesJS Connector icon',
    accent: '#9d4b76',
    svg: `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true" focusable="false">
      <rect width="36" height="36" rx="10" fill="#4a1d35"/>
      <path d="M18 7.5c0 2.2 1.4 3.5 3.8 3.6" stroke="#86efac" stroke-width="1.9" stroke-linecap="round"/>
      <path d="M18 10.5V7.5" stroke="#bbf7d0" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="13.2" cy="15.2" r="2.7" fill="#d882b1"/>
      <circle cx="18" cy="15.2" r="2.7" fill="#c7699c"/>
      <circle cx="22.8" cy="15.2" r="2.7" fill="#d882b1"/>
      <circle cx="15.6" cy="20.1" r="2.7" fill="#b8578b"/>
      <circle cx="20.4" cy="20.1" r="2.7" fill="#c7699c"/>
      <circle cx="18" cy="25" r="2.7" fill="#9d4b76" stroke="#f5d0e5" stroke-width="0.9"/>
    </svg>`,
  },
  'penpot-connector': {
    label: 'Penpot Importer icon',
    accent: '#14b8a6',
    svg: `<svg viewBox="0 0 36 36" fill="none" aria-hidden="true" focusable="false">
      <rect width="36" height="36" rx="10" fill="#18191f"/>
      <path d="M18 7.5 27.5 13v10L18 28.5 8.5 23V13L18 7.5Z" stroke="#31efb8" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M18 7.5 27.5 13 18 18.5 8.5 13 18 7.5Z" fill="#31efb8" fill-opacity="0.24"/>
      <path d="M18 18.5v10" stroke="#31efb8" stroke-width="1.7"/>
      <circle cx="18" cy="13" r="2" fill="#fff"/>
    </svg>`,
  },
}

/** Creates a crisp SVG badge element for a registered plugin ID. */
export function createPluginIconBadge(id: LikhaPluginId, size: 'sm' | 'md' | 'lg' = 'md'): HTMLElement {
  const spec = PLUGIN_ICONS[id]
  const wrap = document.createElement('span')
  wrap.className = `plugin-icon-badge plugin-icon-${size}`
  wrap.setAttribute('role', 'img')
  wrap.setAttribute('aria-label', spec.label)
  wrap.innerHTML = spec.svg
  return wrap
}
