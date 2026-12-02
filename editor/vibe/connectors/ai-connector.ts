/**
 * @fileoverview Zero-Cost-First AI Connector (`GetLikha/likha-plugin-ai` v0.1.0).
 *
 * Prioritizes Chrome's built-in on-device AI (**Gemini Nano** via
 * `self.LanguageModel` or legacy `window.ai.languageModel`) so end users can
 * prompt AI to edit and generate website changes for $0 with zero server cost.
 * Also provides clean bring-your-own-key (BYOK) adapters for OpenAI (ChatGPT),
 * Anthropic (Claude), Google Gemini API, and local Ollama.
 *
 * Security invariant: Every AI-generated HTML/CSS snippet is sanitized through
 * `sanitizeCustomHtml` and `UNSAFE_CSS_RE` before touching the editor canvas.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { AiPluginConfig, AiProviderId } from '../plugin-host'
import { sanitizeCustomHtml } from '../custom-html'
import { UNSAFE_CSS_RE } from '../shared/security'

export type ChromeNanoAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable'

export interface ChromeNanoStatus {
  availability: ChromeNanoAvailability
  api: 'LanguageModel' | 'window.ai' | 'none'
  message: string
}

export interface AiEditContext {
  selectedHtml?: string
  selectedTag?: string
  pageName?: string
  siteName?: string
}

export interface AiWebsiteEditResult {
  provider: AiProviderId
  usedFallback: boolean
  summary: string
  html: string
  css: string
  sanitized: boolean
}

export interface EffectiveAiResolution {
  provider: AiProviderId
  usedFallback: boolean
  canRun: boolean
  downloading: boolean
  reason: string
}

interface ChromeDownloadMonitor {
  addEventListener: (event: 'downloadprogress', listener: (ev: { loaded?: number; total?: number }) => void) => void
}

interface ChromeLanguageModelSession {
  prompt: (input: string) => Promise<string>
  destroy?: () => void
}

interface ChromeLanguageModelApi {
  availability?: () => Promise<string>
  capabilities?: () => Promise<{ available?: string }>
  create: (options?: { systemPrompt?: string; monitor?: (m: ChromeDownloadMonitor) => void }) => Promise<ChromeLanguageModelSession>
}

interface BrowserWithAi {
  LanguageModel?: ChromeLanguageModelApi
  ai?: { languageModel?: ChromeLanguageModelApi }
}

const SYSTEM_PROMPT = [
  'You are Likha Web’s local website editing assistant.',
  'Return ONLY valid JSON with keys: "summary" (short 1-sentence description), "html" (clean semantic HTML snippet without <script>, <style>, or inline event handlers), and "css" (optional safe CSS rules without @import or javascript:).',
  'Keep markup responsive, accessible, and lightweight.',
].join(' ')

/**
 * Inspects the current browser runtime for Chrome's built-in local AI
 * (Gemini Nano) without triggering any paid network calls.
 */
export async function detectChromeNano(runtime: unknown = typeof globalThis !== 'undefined' ? globalThis : {}): Promise<ChromeNanoStatus> {
  const host = (runtime && typeof runtime === 'object' ? runtime : {}) as BrowserWithAi

  if (host.LanguageModel && typeof host.LanguageModel.create === 'function') {
    try {
      const raw = typeof host.LanguageModel.availability === 'function'
        ? await host.LanguageModel.availability()
        : 'available'
      const norm = normalizeAvailability(raw)
      return {
        availability: norm,
        api: 'LanguageModel',
        message: describeAvailability(norm),
      }
    } catch {
      return { availability: 'unavailable', api: 'LanguageModel', message: 'Chrome LanguageModel API reported unavailable in this context.' }
    }
  }

  if (host.ai?.languageModel && typeof host.ai.languageModel.create === 'function') {
    try {
      const caps = typeof host.ai.languageModel.capabilities === 'function'
        ? await host.ai.languageModel.capabilities()
        : { available: 'readily' }
      const norm = normalizeAvailability(caps?.available || 'no')
      return {
        availability: norm,
        api: 'window.ai',
        message: describeAvailability(norm),
      }
    } catch {
      return { availability: 'unavailable', api: 'window.ai', message: 'Chrome window.ai.languageModel reported unavailable.' }
    }
  }

  return {
    availability: 'unavailable',
    api: 'none',
    message: 'Chrome Built-in AI (Gemini Nano) is not detected in this browser. Use Chrome 138+ with Built-in AI enabled, or select Ollama / a BYOK provider below.',
  }
}

function normalizeAvailability(value: unknown): ChromeNanoAvailability {
  const v = String(value || '').toLowerCase()
  if (v === 'available' || v === 'readily') return 'available'
  if (v === 'downloadable' || v === 'after-download') return 'downloadable'
  if (v === 'downloading') return 'downloading'
  return 'unavailable'
}

function describeAvailability(status: ChromeNanoAvailability): string {
  switch (status) {
  case 'available':
    return 'Chrome Built-in AI (Gemini Nano) is ready on this device ($0 local inference).'
  case 'downloadable':
    return 'Chrome Built-in AI (Gemini Nano) is supported and will download the local model on first prompt ($0).'
  case 'downloading':
    return 'Chrome Built-in AI (Gemini Nano) is currently downloading its local model.'
  default:
    return 'Chrome Built-in AI (Gemini Nano) is unavailable on this browser. Select Ollama or a BYOK API key.'
  }
}

/**
 * Parses raw LLM text (including markdown code fences) into a sanitized
 * `{ summary, html, css }` edit payload safe for insertion into Likha Web.
 */
/**
 * Resolves which AI provider will actually execute, implementing graceful
 * hardware degradation: if Chrome Gemini Nano is unavailable, falls back to a
 * cloud or Ollama provider **if and only if** the user explicitly linked one.
 */
export function resolveEffectiveAiProvider(
  config: AiPluginConfig,
  nanoStatus: ChromeNanoStatus,
): EffectiveAiResolution {
  if (config.provider !== 'chrome-nano') {
    const needsKey = config.provider !== 'ollama'
    if (needsKey && !config.apiKey.trim()) {
      return {
        provider: config.provider,
        usedFallback: false,
        canRun: false,
        downloading: false,
        reason: `Link your ${config.provider} API key in Dashboard → Plugins to use this provider.`,
      }
    }
    return {
      provider: config.provider,
      usedFallback: false,
      canRun: true,
      downloading: false,
      reason: `Using ${config.provider}.`,
    }
  }

  if (nanoStatus.availability !== 'unavailable') {
    return {
      provider: 'chrome-nano',
      usedFallback: false,
      canRun: true,
      downloading: nanoStatus.availability === 'downloading',
      reason: nanoStatus.message,
    }
  }

  // Hardware or browser does not meet Chrome Gemini Nano requirements.
  // Only fall back if the user explicitly configured a fallback provider + credentials.
  if (config.fallbackProvider === 'ollama') {
    return {
      provider: 'ollama',
      usedFallback: true,
      canRun: true,
      downloading: false,
      reason: 'Local Gemini Nano is unavailable on this device — using your linked local Ollama fallback.',
    }
  }
  if (config.fallbackProvider !== 'none' && config.apiKey.trim()) {
    return {
      provider: config.fallbackProvider,
      usedFallback: true,
      canRun: true,
      downloading: false,
      reason: `Local Gemini Nano is unavailable on this device — using your linked ${config.fallbackProvider} fallback key.`,
    }
  }

  return {
    provider: 'chrome-nano',
    usedFallback: false,
    canRun: false,
    downloading: false,
    reason: 'This device or browser does not meet Chrome Built-in AI (Gemini Nano) requirements, and no fallback API is linked.',
  }
}

export function parseAndSanitizeAiResponse(
  rawText: string,
  provider: AiProviderId,
  usedFallback = false,
): AiWebsiteEditResult {
  const trimmed = rawText.trim()
  let parsed: Record<string, unknown> | null = null

  // Extract JSON from ```json ... ``` fences or raw braces if present.
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed)
  const candidate = fenced ? fenced[1].trim() : trimmed
  const firstBrace = candidate.indexOf('{')
  const lastBrace = candidate.lastIndexOf('}')
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const obj: unknown = JSON.parse(candidate.slice(firstBrace, lastBrace + 1))
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        parsed = obj as Record<string, unknown>
      }
    } catch {
      // Fall back to treating raw text as an HTML snippet below.
    }
  }

  const rawHtml = parsed && typeof parsed.html === 'string'
    ? parsed.html
    : (!parsed && /<[a-z]/i.test(trimmed) ? trimmed : `<p>${trimmed.replace(/[<>]/g, '')}</p>`)
  const rawCss = parsed && typeof parsed.css === 'string' ? parsed.css.trim() : ''
  const summary = parsed && typeof parsed.summary === 'string' && parsed.summary.trim()
    ? parsed.summary.trim().slice(0, 180)
    : 'Applied AI-generated website update.'

  const cleanResult = sanitizeCustomHtml(rawHtml)
  const safeCss = rawCss && !UNSAFE_CSS_RE.test(rawCss) ? rawCss.slice(0, 16_384) : ''
  const sanitized = cleanResult.strippedUnsafe || (Boolean(rawCss) && !safeCss)

  return { provider, usedFallback, summary, html: cleanResult.html, css: safeCss, sanitized }
}

function buildUserPrompt(instruction: string, context: AiEditContext): string {
  const parts = [`User request: ${instruction.trim()}`]
  if (context.siteName) parts.push(`Site: ${context.siteName}`)
  if (context.pageName) parts.push(`Page: ${context.pageName}`)
  if (context.selectedHtml) {
    parts.push(`Currently selected element (${context.selectedTag || 'block'}):\n${context.selectedHtml.slice(0, 2000)}`)
  }
  return parts.join('\n\n')
}

/**
 * Prompts the configured AI provider (defaulting to Chrome's built-in local
 * Gemini Nano) and returns a sanitized HTML/CSS website edit ready for Likha Web.
 */
export async function generateWebsiteEdit(
  instruction: string,
  context: AiEditContext,
  config: AiPluginConfig,
  deps: { runtime?: unknown; fetchImpl?: typeof fetch; onDownloadProgress?: (percent: number) => void } = {},
): Promise<AiWebsiteEditResult> {
  const prompt = instruction.trim()
  if (!prompt || prompt.length > 2000) {
    throw new Error('Enter a prompt between 1 and 2,000 characters.')
  }
  const userMessage = buildUserPrompt(prompt, context)
  const runtime = (deps.runtime ?? (typeof globalThis !== 'undefined' ? globalThis : {})) as BrowserWithAi

  // Resolve effective provider (supports graceful degradation + opt-in fallback when Nano is unsupported).
  let effectiveProvider: AiProviderId = config.provider
  let usedFallback = false
  if (config.provider === 'chrome-nano') {
    const nanoStatus = await detectChromeNano(runtime)
    const resolved = resolveEffectiveAiProvider(config, nanoStatus)
    if (!resolved.canRun) throw new Error(resolved.reason)
    effectiveProvider = resolved.provider
    usedFallback = resolved.usedFallback
  }

  if (effectiveProvider === 'chrome-nano') {
    const api = runtime.LanguageModel ?? runtime.ai?.languageModel
    if (!api || typeof api.create !== 'function') {
      throw new Error('Chrome Built-in AI (Gemini Nano) is not available in this browser.')
    }
    const session = await api.create({
      systemPrompt: SYSTEM_PROMPT,
      monitor: deps.onDownloadProgress
        ? (m: ChromeDownloadMonitor) => {
          m.addEventListener('downloadprogress', ev => {
            const loaded = typeof ev.loaded === 'number' ? ev.loaded : 0
            const total = typeof ev.total === 'number' && ev.total > 0 ? ev.total : 1
            const pct = Math.min(100, Math.max(0, Math.round((loaded / total) * 100)))
            deps.onDownloadProgress?.(pct)
          })
        }
        : undefined,
    })
    try {
      const response = await session.prompt(userMessage)
      return parseAndSanitizeAiResponse(String(response || ''), 'chrome-nano', false)
    } finally {
      session.destroy?.()
    }
  }

  const fetcher = deps.fetchImpl ?? globalThis.fetch
  if (typeof fetcher !== 'function') {
    throw new Error('Fetch API is unavailable in this runtime.')
  }

  const safeProviderFetch = async (label: string, url: string, init: RequestInit): Promise<Record<string, unknown>> => {
    let res: Response
    try {
      res = await fetcher(url, { ...init, signal: AbortSignal.timeout(25_000) })
    } catch {
      throw new Error(`Could not reach ${label} (network error or 25s timeout).`)
    }
    if (!res.ok) throw new Error(`${label} request failed (HTTP ${res.status}).`)
    try {
      const parsed: unknown = await res.json()
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('non-object')
      }
      return parsed as Record<string, unknown>
    } catch {
      throw new Error(`${label} returned an invalid JSON response.`)
    }
  }

  if (effectiveProvider === 'ollama') {
    const base = (config.ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '')
    const data = await safeProviderFetch(`Ollama (${base})`, `${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model || 'llama3.2',
        stream: false,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
      }),
    }) as { message?: { content?: string } }
    return parseAndSanitizeAiResponse(String(data.message?.content || ''), 'ollama', usedFallback)
  }

  if (!config.apiKey) {
    throw new Error(`Add your ${effectiveProvider} API key in Dashboard → Plugins before prompting this provider.`)
  }

  if (effectiveProvider === 'openai') {
    const data = await safeProviderFetch('OpenAI', 'https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
      }),
    }) as { choices?: Array<{ message?: { content?: string } }> }
    return parseAndSanitizeAiResponse(String(data.choices?.[0]?.message?.content || ''), 'openai', usedFallback)
  }

  if (effectiveProvider === 'anthropic') {
    const data = await safeProviderFetch('Anthropic', 'https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model || 'claude-3-5-haiku-latest',
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: userMessage }],
      }),
    }) as { content?: Array<{ text?: string }> }
    return parseAndSanitizeAiResponse(String(data.content?.[0]?.text || ''), 'anthropic', usedFallback)
  }

  // Google Gemini API (BYOK)
  const model = encodeURIComponent(config.model || 'gemini-2.0-flash')
  const data = await safeProviderFetch(
    'Gemini API',
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(config.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userMessage }] }],
      }),
    },
  ) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
  return parseAndSanitizeAiResponse(String(data.candidates?.[0]?.content?.parts?.[0]?.text || ''), 'gemini', usedFallback)
}
