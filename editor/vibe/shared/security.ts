/**
 * @fileoverview Shared security primitives and runtime validators used by both
 * the browser editor (`editor/vibe/`) and the Cloudflare Worker (`server/vibe/`).
 *
 * Kept intentionally free of DOM/browser-only APIs (such as `DOMPurify` or `DOMParser`)
 * so that client-side and Worker-side validation share a single source of truth
 * without drifting.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

/** Maximum byte length for project-level custom CSS (`vibeCustomCss`). */
export const MAX_CUSTOM_CSS_BYTES = 32 * 1024

/** Maximum number of CSS plugins allowed per project (`vibeCssPlugins`). */
export const MAX_CSS_PLUGINS = 12

/** Maximum byte length for a single CSS plugin stylesheet. */
export const MAX_CSS_PLUGIN_BYTES = 64 * 1024

/** Maximum number of reusable HTML blocks a single CSS plugin may register. */
export const MAX_CSS_PLUGIN_BLOCKS = 8

/**
 * Matches CSS constructs that can break out of `<style>` tags, load remote
 * stylesheets, or execute legacy script expressions.
 */
export const UNSAFE_CSS_RE =
  /(?:javascript|vbscript):|expression\s*\(|@import|<\/style|behavior\s*:|-moz-binding\s*:|url\(\s*['"]?\s*(?:javascript|vbscript|data:(?:text\/html|image\/svg\+xml|application\/))/i

/** HTML element names forbidden in untrusted project markup and embeds. */
export const FORBIDDEN_HTML_TAGS = [
  'script',
  'object',
  'embed',
  'base',
  'meta',
  'link',
  'style',
  'svg',
  'math',
] as const

/** Set form of {@link FORBIDDEN_HTML_TAGS} for O(1) lookups during AST/streaming walks. */
export const FORBIDDEN_HTML_TAG_SET: ReadonlySet<string> = new Set(FORBIDDEN_HTML_TAGS)

/** HTML attributes whose values are interpreted as URLs and must pass {@link safeUrl}. */
export const URI_ATTRIBUTES: ReadonlySet<string> = new Set([
  'href',
  'src',
  'poster',
  'action',
  'formaction',
  'xlink:href',
  'background',
])

/** Default sandbox attribute applied to sanitized HTTPS iframe embeds. */
export const DEFAULT_EMBED_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox'

/** Explicit allow-list of iframe `sandbox` tokens permitted in Likha Web projects. */
export const ALLOWED_IFRAME_SANDBOX_TOKENS: ReadonlySet<string> = new Set([
  'allow-scripts',
  'allow-same-origin',
  'allow-forms',
  'allow-popups',
  'allow-popups-to-escape-sandbox',
  'allow-presentation',
])

const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[?::1\]?|\[?fe80:.*|\[?fc[0-9a-f]{2}:.*|\[?fd[0-9a-f]{2}:.*)$/i

const PUBLIC_HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i

/**
 * Computes the exact UTF-8 byte length of a string across browsers, Cloudflare
 * Workers (`TextEncoder`), and Jest jsdom environments (`Blob`).
 */
export function utf8ByteLength(value: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value).length
  if (typeof Blob !== 'undefined') return new Blob([value]).size
  return unescape(encodeURIComponent(value)).length
}

/**
 * Escapes HTML special characters (`&`, `<`, `>`, `"`, `'`) for safe insertion
 * into HTML text nodes and double-quoted attribute values.
 */
export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[char]!,
  )
}

/** Returns true if a string contains ASCII control characters (0x00–0x1F or 0x7F). */
export function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code <= 0x1F || code === 0x7F) return true
  }
  return false
}

/** Strips ASCII control characters (0x00–0x1F and 0x7F) from untrusted text. */
export function stripControlChars(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code > 0x1F && code !== 0x7F) out += value[i]
  }
  return out
}

/** Returns true if a hostname targets loopback, RFC1918, link-local, or ULA private space. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase()
  return !host || PRIVATE_HOST_RE.test(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host)
}

/**
 * Validates that a URL used in HTML attributes or assets uses a safe scheme
 * (`https:`, `http:`, `mailto:`, `tel:`, or base64 raster image `data:`).
 * Rejects control characters and entity-encoded schemes (such as `&#` or `&colon;`).
 */
export function safeUrl(value: string): boolean {
  if (hasControlChars(value)) return false
  if (/^data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+$/i.test(value)) return true
  if (/&#|&colon;/i.test(value)) return false
  try {
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(value, 'https://local.invalid/').protocol)
  } catch {
    return false
  }
}

/**
 * Validates that an iframe embed URL is strictly `https:`, contains no embedded
 * credentials, and targets a public hostname (blocking loopback/RFC1918/link-local IPs).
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

/**
 * Validates that an iframe `sandbox` attribute is non-empty and contains only
 * tokens from {@link ALLOWED_IFRAME_SANDBOX_TOKENS}.
 */
export function safeEmbedSandbox(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return false
  const tokens = raw.trim().toLowerCase().split(/\s+/)
  if (!tokens.length) return false
  return tokens.every(token => ALLOWED_IFRAME_SANDBOX_TOKENS.has(token))
}

/**
 * Runtime-validates the structure, size limits, and CSS safety of a `vibeCssPlugins`
 * array without relying on browser-only DOM APIs. Returns any embedded block HTML
 * strings so the caller (e.g. Worker `HTMLRewriter` or browser `DOMPurify`) can
 * verify their markup.
 *
 * @throws {Error} When the plugin list exceeds count/size limits or contains unsafe CSS.
 */
export function validateCssPluginsPayload(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new Error('Invalid CSS plugins list in project.')
  if (raw.length > MAX_CSS_PLUGINS) {
    throw new Error(`A project can contain at most ${MAX_CSS_PLUGINS} CSS plugins.`)
  }
  const blockHtmlSnippets: string[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Invalid CSS plugin entry.')
    }
    const rec = item as Record<string, unknown>
    if (typeof rec.name !== 'string' || !rec.name.trim() || rec.name.length > 120) {
      throw new Error('CSS plugin name is invalid.')
    }
    if (typeof rec.css !== 'string' || !rec.css.trim()) {
      throw new Error('CSS plugin stylesheet cannot be empty.')
    }
    if (utf8ByteLength(rec.css) > MAX_CSS_PLUGIN_BYTES || UNSAFE_CSS_RE.test(rec.css)) {
      throw new Error('CSS plugin stylesheet is invalid or exceeds the 64 KiB limit.')
    }
    if (rec.blocks !== undefined) {
      if (!Array.isArray(rec.blocks) || rec.blocks.length > MAX_CSS_PLUGIN_BLOCKS) {
        throw new Error(`A CSS plugin can define at most ${MAX_CSS_PLUGIN_BLOCKS} blocks.`)
      }
      for (const blk of rec.blocks) {
        if (!blk || typeof blk !== 'object' || Array.isArray(blk)) {
          throw new Error('Invalid CSS plugin block.')
        }
        const blockRec = blk as Record<string, unknown>
        if (typeof blockRec.content === 'string' && blockRec.content.includes('<')) {
          blockHtmlSnippets.push(blockRec.content)
        }
      }
    }
  }
  return blockHtmlSnippets
}
