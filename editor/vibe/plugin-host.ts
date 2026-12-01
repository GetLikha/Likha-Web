/**
 * @fileoverview Optional plugin and connector host registry for Likha Web.
 *
 * Keeps format connectors (Silex, GrapesJS, Penpot) and the AI Assistant
 * connector strictly optional and cleanly decoupled from core Milestone 4
 * persistence, collaboration, and publishing workflows.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export type LikhaPluginId = 'silex-connector' | 'grapesjs-connector' | 'penpot-connector' | 'ai-connector'

export type AiProviderId = 'chrome-nano' | 'openai' | 'anthropic' | 'gemini' | 'ollama'
export type AiFallbackProviderId = 'none' | 'openai' | 'anthropic' | 'gemini' | 'ollama'

export interface LikhaPluginManifest {
  id: LikhaPluginId
  name: string
  version: string
  category: 'connector' | 'ai'
  repoUrl: string
  summary: string
  capabilities: string[]
  defaultEnabled: boolean
}

export interface AiPluginConfig {
  provider: AiProviderId
  fallbackProvider: AiFallbackProviderId
  apiKey: string
  model: string
  ollamaUrl: string
}

export const ENABLED_PLUGINS_STORAGE_KEY = 'likha-enabled-plugins-v1'
export const AI_CONFIG_STORAGE_KEY = 'likha-ai-plugin-config-v1'

/** Canonical catalog of official v0.1.0 Likha Web plugins and their standalone repositories. */
export const LIKHA_PLUGIN_CATALOG: readonly LikhaPluginManifest[] = [
  {
    id: 'silex-connector',
    name: 'Silex V3 Connector',
    version: '0.1.0',
    category: 'connector',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-silex',
    summary: 'Import Silex V3 website.json projects into Likha Web and export Likha Web sites back to Silex V3 format with compatibility warnings.',
    capabilities: ['Import Silex V3', 'Export Silex V3', 'Compatibility Report'],
    defaultEnabled: true,
  },
  {
    id: 'grapesjs-connector',
    name: 'GrapesJS Connector',
    version: '0.1.0',
    category: 'connector',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-grapesjs',
    summary: 'Bidirectional import and portable export for upstream GrapesJS ProjectData JSON, explicitly accounting for Likha-specific extensions.',
    capabilities: ['Import GrapesJS', 'Export GrapesJS', 'Token & CSS Inlining'],
    defaultEnabled: true,
  },
  {
    id: 'penpot-connector',
    name: 'Penpot Importer',
    version: '0.1.0',
    category: 'connector',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-penpot',
    summary: 'Translate Penpot .penpot archives and JSON artboards directly into editable Likha Web pages, Flex/Grid layouts, typography, and design tokens.',
    capabilities: ['Import .penpot ZIP', 'Import Penpot JSON', 'Layout & Token Mapping'],
    defaultEnabled: true,
  },
  {
    id: 'ai-connector',
    name: 'AI Website Assistant',
    version: '0.1.0',
    category: 'ai',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-ai',
    summary: 'Prompt AI to edit text, restyle elements, or generate sections directly in the editor. Prioritizes Chrome’s built-in local Gemini Nano ($0), with optional ChatGPT, Claude, Gemini API, and Ollama support.',
    capabilities: ['Chrome Gemini Nano ($0)', 'ChatGPT / Claude / Gemini', 'Local Ollama'],
    defaultEnabled: true,
  },
]

const VALID_PLUGIN_IDS = new Set<LikhaPluginId>(LIKHA_PLUGIN_CATALOG.map(p => p.id))
const VALID_AI_PROVIDERS = new Set<AiProviderId>(['chrome-nano', 'openai', 'anthropic', 'gemini', 'ollama'])
const VALID_AI_FALLBACKS = new Set<AiFallbackProviderId>(['none', 'openai', 'anthropic', 'gemini', 'ollama'])

/**
 * Returns the persisted set of enabled plugin IDs, falling back safely to the
 * catalog defaults when storage is unavailable or corrupted.
 */
export function readEnabledPlugins(storage?: Pick<Storage, 'getItem'>): Set<LikhaPluginId> {
  const defaults = new Set<LikhaPluginId>(
    LIKHA_PLUGIN_CATALOG.filter(p => p.defaultEnabled).map(p => p.id),
  )
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    const raw = store?.getItem(ENABLED_PLUGINS_STORAGE_KEY)
    if (!raw) return defaults
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return defaults
    const next = new Set<LikhaPluginId>()
    for (const item of parsed) {
      if (typeof item === 'string' && VALID_PLUGIN_IDS.has(item as LikhaPluginId)) {
        next.add(item as LikhaPluginId)
      }
    }
    return next
  } catch {
    return defaults
  }
}

/** Checks whether a specific optional plugin is currently enabled. */
export function isPluginEnabled(id: LikhaPluginId, storage?: Pick<Storage, 'getItem'>): boolean {
  return readEnabledPlugins(storage).has(id)
}

/** Enables or disables a plugin and persists the updated selection. */
export function setPluginEnabled(
  id: LikhaPluginId,
  enabled: boolean,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): Set<LikhaPluginId> {
  const current = readEnabledPlugins(storage)
  if (enabled) current.add(id)
  else current.delete(id)
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    store?.setItem(ENABLED_PLUGINS_STORAGE_KEY, JSON.stringify(Array.from(current)))
  } catch {
    // Storage may be unavailable in private browsing; return updated set in memory.
  }
  return current
}

/** Default AI connector settings: Chrome Built-in Gemini Nano ($0 local inference, no cloud fallback). */
export const DEFAULT_AI_CONFIG: AiPluginConfig = {
  provider: 'chrome-nano',
  fallbackProvider: 'none',
  apiKey: '',
  model: '',
  ollamaUrl: 'http://localhost:11434',
}

/** Reads the user's saved AI connector configuration from browser storage. */
export function readAiPluginConfig(storage?: Pick<Storage, 'getItem'>): AiPluginConfig {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    const raw = store?.getItem(AI_CONFIG_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_AI_CONFIG }
    const parsed = JSON.parse(raw) as Partial<AiPluginConfig>
    const provider = parsed.provider && VALID_AI_PROVIDERS.has(parsed.provider)
      ? parsed.provider
      : 'chrome-nano'
    const fallbackProvider = parsed.fallbackProvider && VALID_AI_FALLBACKS.has(parsed.fallbackProvider)
      ? parsed.fallbackProvider
      : 'none'
    return {
      provider,
      fallbackProvider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim().slice(0, 256) : '',
      model: typeof parsed.model === 'string' ? parsed.model.trim().slice(0, 120) : '',
      ollamaUrl: typeof parsed.ollamaUrl === 'string' && /^https?:\/\//i.test(parsed.ollamaUrl.trim())
        ? parsed.ollamaUrl.trim().replace(/\/+$/, '').slice(0, 200)
        : DEFAULT_AI_CONFIG.ollamaUrl,
    }
  } catch {
    return { ...DEFAULT_AI_CONFIG }
  }
}

/** Persists the user's AI connector configuration strictly in local browser storage. */
export function saveAiPluginConfig(
  config: Partial<AiPluginConfig>,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): AiPluginConfig {
  const merged: AiPluginConfig = {
    ...readAiPluginConfig(storage),
    ...config,
  }
  const normalized: AiPluginConfig = {
    provider: VALID_AI_PROVIDERS.has(merged.provider) ? merged.provider : 'chrome-nano',
    fallbackProvider: VALID_AI_FALLBACKS.has(merged.fallbackProvider) ? merged.fallbackProvider : 'none',
    apiKey: String(merged.apiKey || '').trim().slice(0, 256),
    model: String(merged.model || '').trim().slice(0, 120),
    ollamaUrl: /^https?:\/\//i.test(String(merged.ollamaUrl || '').trim())
      ? String(merged.ollamaUrl).trim().replace(/\/+$/, '').slice(0, 200)
      : DEFAULT_AI_CONFIG.ollamaUrl,
  }
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    store?.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    // Ignore storage quota errors in restricted browsing contexts.
  }
  return normalized
}
