// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import DOMPurify from 'dompurify'

export const MAX_CUSTOM_HTML_BYTES = 32 * 1024

export const DEFAULT_EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox'

export const ALLOWED_IFRAME_SANDBOX_TOKENS = new Set([
  'allow-scripts',
  'allow-same-origin',
  'allow-forms',
  'allow-popups',
  'allow-popups-to-escape-sandbox',
  'allow-presentation',
])

const PRIVATE_HOST_RE = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[?::1\]?|\[?fe80:.*|\[?fc[0-9a-f]{2}:.*|\[?fd[0-9a-f]{2}:.*)$/i
const PUBLIC_HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i

/**
 * Validates that an iframe embed URL is strictly HTTPS, has no embedded
 * credentials, and targets a public domain (blocking loopback/private IPs).
 */
export function safeEmbedUrl(raw: string): boolean {
  const value = raw.trim()
  if (!value || value.length > 2048 || /[\s\r\n\0]|&#|&colon;/i.test(value)) return false
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:') return false
    if (parsed.username || parsed.password) return false
    const host = parsed.hostname.toLowerCase()
    if (!host || PRIVATE_HOST_RE.test(host) || !PUBLIC_HOSTNAME_RE.test(host)) return false
    return true
  } catch {
    return false
  }
}

export function safeEmbedSandbox(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return false
  const tokens = raw.trim().toLowerCase().split(/\s+/)
  if (!tokens.length) return false
  return tokens.every(token => ALLOWED_IFRAME_SANDBOX_TOKENS.has(token))
}

export interface EmbedProviderPreset {
  id: string
  name: string
  hint: string
  placeholder: string
  defaultHeight: number
}

export const EMBED_PROVIDER_PRESETS: EmbedProviderPreset[] = [
  {
    id: 'google-maps',
    name: 'Google Maps',
    hint: 'In Google Maps click Share → Embed a map → Copy HTML and paste it below.',
    placeholder: 'https://www.google.com/maps/embed?pb=...',
    defaultHeight: 400,
  },
  {
    id: 'google-forms',
    name: 'Google Forms',
    hint: 'In Google Forms click Send → <> Embed HTML (or paste the form link).',
    placeholder: 'https://docs.google.com/forms/d/e/.../viewform?embedded=true',
    defaultHeight: 640,
  },
  {
    id: 'booking',
    name: 'Appointments (Calendly / Cal.com)',
    hint: 'Paste your Calendly, Cal.com, Square, or Acuity booking link or iframe code.',
    placeholder: 'https://calendly.com/your-business/30min',
    defaultHeight: 680,
  },
  {
    id: 'video',
    name: 'YouTube / Vimeo Video',
    hint: 'Paste a YouTube or Vimeo link or embed snippet (uses privacy-enhanced mode for YouTube).',
    placeholder: 'https://www.youtube.com/watch?v=...',
    defaultHeight: 380,
  },
  {
    id: 'widget',
    name: 'Widget / Plugin (Bawkbox, Typeform, Tally, etc.)',
    hint: 'Paste an HTTPS iframe embed snippet or widget URL. Script tags are stripped for security.',
    placeholder: 'https://...',
    defaultHeight: 480,
  },
]

export interface ParsedEmbed {
  src: string
  title: string
  height: number
  provider: string
  strippedScripts: boolean
}

function normalizeProviderUrl(rawUrl: string): { url: string; provider: string } {
  const parsed = new URL(rawUrl)
  const host = parsed.hostname.toLowerCase()

  // YouTube share/watch URLs -> privacy-enhanced youtube-nocookie embed
  if (host === 'youtu.be') {
    const id = parsed.pathname.replace(/^\//, '').split('/')[0]
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return { url: `https://www.youtube-nocookie.com/embed/${id}`, provider: 'YouTube' }
    }
  }
  if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') {
    const vid = parsed.searchParams.get('v')
    if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
      return { url: `https://www.youtube-nocookie.com/embed/${vid}`, provider: 'YouTube' }
    }
    if (parsed.pathname.startsWith('/embed/')) {
      return { url: `https://www.youtube-nocookie.com${parsed.pathname}${parsed.search}`, provider: 'YouTube' }
    }
  }
  if (host === 'www.youtube-nocookie.com' || host === 'youtube-nocookie.com') {
    return { url: parsed.toString(), provider: 'YouTube' }
  }

  // Google Maps
  if ((host === 'www.google.com' || host === 'maps.google.com') && parsed.pathname.startsWith('/maps')) {
    return { url: parsed.toString(), provider: 'Google Maps' }
  }

  // Google Forms: auto-add embedded=true if viewform
  if (host === 'docs.google.com' && parsed.pathname.includes('/forms/')) {
    if (!parsed.searchParams.has('embedded')) parsed.searchParams.set('embedded', 'true')
    return { url: parsed.toString(), provider: 'Google Forms' }
  }

  if (host.endsWith('calendly.com')) return { url: parsed.toString(), provider: 'Calendly' }
  if (host === 'cal.com' || host.endsWith('.cal.com')) return { url: parsed.toString(), provider: 'Cal.com' }
  if (host.endsWith('vimeo.com')) return { url: parsed.toString(), provider: 'Vimeo' }
  if (host.endsWith('openstreetmap.org')) return { url: parsed.toString(), provider: 'OpenStreetMap' }
  if (host.endsWith('typeform.com')) return { url: parsed.toString(), provider: 'Typeform' }
  if (host.endsWith('tally.so')) return { url: parsed.toString(), provider: 'Tally' }
  if (host.endsWith('bawkbox.com')) return { url: parsed.toString(), provider: 'Bawkbox' }

  return { url: parsed.toString(), provider: 'HTTPS Embed' }
}

/**
 * Parses either a raw HTTPS URL or an HTML embed snippet (such as Google Maps,
 * Google Forms, Calendly, YouTube, or Bawkbox iframe HTML) into a validated,
 * strictly sandboxed embed descriptor.
 */
export function parseEmbedInput(raw: string, options?: { title?: string; height?: number }): ParsedEmbed {
  const input = raw.trim()
  if (!input) throw new Error('Paste an HTTPS embed URL or iframe embed snippet.')
  if (new Blob([input]).size > MAX_CUSTOM_HTML_BYTES) {
    throw new Error('Embed code exceeds the 32 KiB limit.')
  }

  const strippedScripts = /<script\b/i.test(input)
  let extractedSrc: string
  let extractedTitle = ''
  let extractedHeight: number | undefined

  if (input.includes('<')) {
    const doc = new DOMParser().parseFromString(input, 'text/html')
    const iframe = doc.querySelector('iframe')
    if (!iframe) {
      throw new Error('No <iframe> found. Paste an HTTPS embed URL or an <iframe> snippet (script-only widgets are blocked for security).')
    }
    extractedSrc = (iframe.getAttribute('src') || '').trim()
    extractedTitle = (iframe.getAttribute('title') || '').trim()
    const rawHeight = iframe.getAttribute('height') || ''
    const heightNum = Number.parseInt(rawHeight, 10)
    if (Number.isFinite(heightNum) && heightNum >= 120 && heightNum <= 2400) {
      extractedHeight = heightNum
    }
  } else {
    extractedSrc = input
  }

  if (!safeEmbedUrl(extractedSrc)) {
    throw new Error('Embed URL must be a valid public https:// address (no http://, javascript:, data:, or local network addresses).')
  }

  const normalized = normalizeProviderUrl(extractedSrc)
  if (!safeEmbedUrl(normalized.url)) {
    throw new Error('Normalized embed URL failed security validation.')
  }

  const height = Math.max(120, Math.min(2400, Math.round(options?.height ?? extractedHeight ?? 450)))
  const title = (options?.title?.trim() || extractedTitle || `${normalized.provider} embed`).slice(0, 120)

  return {
    src: normalized.url,
    title,
    height,
    provider: normalized.provider,
    strippedScripts,
  }
}

function escapeAttr(value: string): string {
  return value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[ch]!)
}

export function buildSafeEmbedHtml(embed: ParsedEmbed): string {
  return `<div class="likha-embed" data-likha-embed="${escapeAttr(embed.provider)}" style="width:100%;max-width:100%;margin:16px 0;"><iframe src="${escapeAttr(embed.src)}" title="${escapeAttr(embed.title)}" loading="lazy" referrerpolicy="no-referrer" sandbox="${DEFAULT_EMBED_SANDBOX}" style="width:100%;height:${embed.height}px;border:0;border-radius:12px;display:block;background:#f4f6f8;"></iframe></div>`
}

export interface SanitizedHtmlResult {
  html: string
  strippedUnsafe: boolean
}

const CUSTOM_HTML_FORBID_TAGS = ['script', 'object', 'embed', 'base', 'meta', 'link', 'style', 'svg', 'math', 'noscript', 'template']

/**
 * Sanitizes user-pasted custom HTML snippets (tables, semantic layouts, badges,
 * forms, and safe HTTPS iframes) while ruthlessly stripping scripts, inline
 * event handlers, srcdoc, and non-HTTPS/unsandboxed iframes.
 */
export function sanitizeCustomHtml(raw: string): SanitizedHtmlResult {
  const input = raw.trim()
  if (!input) throw new Error('Enter HTML code to insert.')
  if (new Blob([input]).size > MAX_CUSTOM_HTML_BYTES) {
    throw new Error('Custom HTML cannot exceed 32 KiB.')
  }

  let strippedUnsafe = /<script\b|on[a-z]+\s*=|javascript:|srcdoc\s*=/i.test(input)

  const clean = DOMPurify.sanitize(input, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['iframe'],
    FORBID_TAGS: CUSTOM_HTML_FORBID_TAGS,
    FORBID_ATTR: ['srcdoc', 'srcset', 'ping', 'autofocus'],
    ADD_ATTR: ['sandbox', 'loading', 'referrerpolicy', 'allowfullscreen', 'title', 'target', 'rel'],
  })

  if (DOMPurify.removed.length > 0) strippedUnsafe = true

  // Post-process with inert DOMParser to enforce strict iframe rules.
  const doc = new DOMParser().parseFromString(clean, 'text/html')
  doc.querySelectorAll('iframe').forEach(iframe => {
    const src = (iframe.getAttribute('src') || '').trim()
    if (!safeEmbedUrl(src)) {
      iframe.remove()
      strippedUnsafe = true
      return
    }
    const normalized = normalizeProviderUrl(src)
    iframe.setAttribute('src', normalized.url)
    iframe.setAttribute('sandbox', DEFAULT_EMBED_SANDBOX)
    iframe.setAttribute('loading', 'lazy')
    iframe.setAttribute('referrerpolicy', 'no-referrer')
    if (!iframe.getAttribute('title')) iframe.setAttribute('title', `${normalized.provider} embed`)
    iframe.removeAttribute('srcdoc')
    iframe.removeAttribute('allow')
  })

  const finalHtml = doc.body.innerHTML.trim()
  if (!finalHtml) {
    throw new Error('No safe HTML remained after removing unsupported scripts or unsafe embeds.')
  }

  return { html: finalHtml, strippedUnsafe }
}

/**
 * Extracts all unique, strictly validated HTTPS origins from <iframe> elements
 * in exported HTML so _headers can emit a minimal, wildcard-free frame-src CSP.
 */
export function collectEmbedOrigins(htmlPages: string[]): string[] {
  const origins = new Set<string>()
  const iframeSrcRe = /<iframe\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi
  for (const html of htmlPages) {
    let match: RegExpExecArray | null
    iframeSrcRe.lastIndex = 0
    while ((match = iframeSrcRe.exec(html)) !== null) {
      const src = match[1].replace(/&amp;/g, '&').trim()
      if (!safeEmbedUrl(src)) continue
      try {
        const origin = new URL(src).origin
        if (/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?$/i.test(origin)) origins.add(origin)
      } catch {
        // Ignore malformed URLs
      }
    }
  }
  return Array.from(origins).sort()
}
