import { describe, expect, it } from '@jest/globals'
import {
  detectChromeNano,
  generateWebsiteEdit,
  parseAndSanitizeAiResponse,
  resolveEffectiveAiProvider,
} from './ai-connector'
import { computeFloatingCardPosition } from '../editor/ai-assistant'
import { DEFAULT_AI_CONFIG, isPluginEnabled, setPluginEnabled } from '../plugin-host'

describe('Suite 4: AI Connector (Chrome Gemini Nano + BYOK) & Plugin Host (v0.1.0)', () => {
  it('detects Chrome Built-in AI (LanguageModel and legacy window.ai) and runs $0 local prompts', async () => {
    let destroyed = false
    const modernRuntime = {
      LanguageModel: {
        availability: async () => 'available',
        create: async () => ({
          prompt: async () => '```json\n{"summary":"Added hero banner","html":"<section><h1>Built with Nano</h1><script>alert(1)</script></section>","css":".hero { padding: 48px; }"}\n```',
          destroy: () => { destroyed = true },
        }),
      },
    }

    const status = await detectChromeNano(modernRuntime)
    expect(status.availability).toBe('available')
    expect(status.api).toBe('LanguageModel')

    const edit = await generateWebsiteEdit(
      'Create a hero banner',
      { siteName: 'Kape & Co.', pageName: 'Home' },
      { ...DEFAULT_AI_CONFIG, provider: 'chrome-nano' },
      { runtime: modernRuntime },
    )
    expect(destroyed).toBe(true)
    expect(edit.provider).toBe('chrome-nano')
    expect(edit.html).toContain('<h1>Built with Nano</h1>')
    expect(edit.html).not.toContain('<script>')
    expect(edit.sanitized).toBe(true)

    const legacyStatus = await detectChromeNano({
      ai: { languageModel: { capabilities: async () => ({ available: 'after-download' }), create: async () => ({ prompt: async () => '' }) } },
    })
    expect(legacyStatus.availability).toBe('downloadable')
    expect(legacyStatus.api).toBe('window.ai')
  })

  it('supports Ollama, OpenAI, Anthropic, and Gemini BYOK adapters and sanitizes unsafe CSS/HTML', async () => {
    const okJson = (payload: unknown) => ({ ok: true, status: 200, json: async () => payload })
    const fakeFetch = (async (url: string | URL | Request) => {
      const target = String(url)
      if (target.includes('/api/chat')) {
        return okJson({ message: { content: '{"summary":"Ollama section","html":"<section><p>Local</p></section>","css":""}' } })
      }
      if (target.includes('api.openai.com')) {
        return okJson({ choices: [{ message: { content: '{"summary":"OpenAI update","html":"<h2>ChatGPT</h2>","css":""}' } }] })
      }
      if (target.includes('api.anthropic.com')) {
        return okJson({ content: [{ text: '{"summary":"Claude update","html":"<h2>Claude</h2>","css":""}' }] })
      }
      return okJson({ candidates: [{ content: { parts: [{ text: '{"summary":"Gemini update","html":"<h2>Gemini</h2>","css":""}' }] } }] })
    }) as unknown as typeof fetch

    const ollamaRes = await generateWebsiteEdit('Make a section', {}, { ...DEFAULT_AI_CONFIG, provider: 'ollama' }, { fetchImpl: fakeFetch })
    expect(ollamaRes.html).toContain('Local')

    const openaiRes = await generateWebsiteEdit('Make heading', {}, { ...DEFAULT_AI_CONFIG, provider: 'openai', apiKey: 'sk-test' }, { fetchImpl: fakeFetch })
    expect(openaiRes.html).toContain('ChatGPT')

    const claudeRes = await generateWebsiteEdit('Make heading', {}, { ...DEFAULT_AI_CONFIG, provider: 'anthropic', apiKey: 'sk-ant' }, { fetchImpl: fakeFetch })
    expect(claudeRes.html).toContain('Claude')

    const geminiRes = await generateWebsiteEdit('Make heading', {}, { ...DEFAULT_AI_CONFIG, provider: 'gemini', apiKey: 'AIza-test' }, { fetchImpl: fakeFetch })
    expect(geminiRes.html).toContain('Gemini')

    const xss = parseAndSanitizeAiResponse('{"html":"<img src=x onerror=alert(1)>","css":"@import url(https://evil.test/x.css)"}', 'chrome-nano')
    expect(xss.html).not.toContain('onerror')
    expect(xss.css).toBe('')
    expect(xss.sanitized).toBe(true)
  })

  it('persists optional plugin enable/disable state cleanly in plugin-host', () => {
    const mem = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v) },
    }
    expect(isPluginEnabled('ai-connector', fakeStorage)).toBe(false)
    setPluginEnabled('ai-connector', true, fakeStorage)
    expect(isPluginEnabled('ai-connector', fakeStorage)).toBe(true)
    setPluginEnabled('ai-connector', false, fakeStorage)
    expect(isPluginEnabled('ai-connector', fakeStorage)).toBe(false)
    expect(isPluginEnabled('silex-connector', fakeStorage)).toBe(false)
  })

  it('reports live Gemini Nano download progress and gracefully degrades with opt-in fallback only', async () => {
    // 1. Live downloadprogress events flow to onDownloadProgress
    const progressEvents: number[] = []
    const downloadingRuntime = {
      LanguageModel: {
        availability: async () => 'downloadable',
        create: async (opts?: { monitor?: (m: { addEventListener: (e: 'downloadprogress', fn: (ev: { loaded: number; total: number }) => void) => void }) => void }) => {
          opts?.monitor?.({
            addEventListener: (_event, fn) => {
              fn({ loaded: 0.45, total: 1 })
              fn({ loaded: 1, total: 1 })
            },
          })
          return { prompt: async () => '{"summary":"Downloaded & applied","html":"<p>Ready</p>","css":""}' }
        },
      },
    }
    const dlRes = await generateWebsiteEdit(
      'Add a paragraph',
      {},
      { ...DEFAULT_AI_CONFIG, provider: 'chrome-nano' },
      { runtime: downloadingRuntime, onDownloadProgress: pct => progressEvents.push(pct) },
    )
    expect(progressEvents).toEqual([45, 100])
    expect(dlRes.usedFallback).toBe(false)

    // 2. Hardware unsupported + NO fallback linked -> degrades gracefully with zero cloud calls
    const unavailableStatus = await detectChromeNano({})
    const noFallback = resolveEffectiveAiProvider({ ...DEFAULT_AI_CONFIG, provider: 'chrome-nano', fallbackProvider: 'none' }, unavailableStatus)
    expect(noFallback.canRun).toBe(false)
    expect(noFallback.usedFallback).toBe(false)

    // 3. Fallback selected WITHOUT API key -> still refuses to call cloud
    const missingKey = resolveEffectiveAiProvider({ ...DEFAULT_AI_CONFIG, provider: 'chrome-nano', fallbackProvider: 'openai', apiKey: '' }, unavailableStatus)
    expect(missingKey.canRun).toBe(false)

    // 4. Fallback selected WITH linked API key -> automatically falls back and sets usedFallback: true
    let calledCloud = false
    const cloudFetch = (async () => {
      calledCloud = true
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"summary":"Cloud fallback","html":"<h2>Fallback</h2>","css":""}' } }] }) }
    }) as unknown as typeof fetch

    const fbRes = await generateWebsiteEdit(
      'Make heading',
      {},
      { ...DEFAULT_AI_CONFIG, provider: 'chrome-nano', fallbackProvider: 'openai', apiKey: 'sk-linked' },
      { runtime: {}, fetchImpl: cloudFetch },
    )
    expect(calledCloud).toBe(true)
    expect(fbRes.provider).toBe('openai')
    expect(fbRes.usedFallback).toBe(true)

    // 5. Floating contextual card positions beside & below cursor and clamps inside viewport
    expect(computeFloatingCardPosition({ x: 100, y: 120 }, 380, 220, 1280, 800)).toEqual({ left: 114, top: 134 })
    expect(computeFloatingCardPosition({ x: 1200, y: 760 }, 380, 220, 1280, 800)).toEqual({ left: 888, top: 568 })
  })
})
