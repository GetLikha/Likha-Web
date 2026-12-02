/**
 * @fileoverview Optional plugin and connector host registry for Likha Web.
 *
 * All plugins start uninstalled and disabled by default (`defaultEnabled: false`).
 * Users explicitly install, update, configure, enable/disable, or uninstall each
 * plugin from `/plugins`.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export type LikhaPluginId =
  | 'silex-connector'
  | 'grapesjs-connector'
  | 'penpot-connector'
  | 'ai-connector'
  | 'search-connector'
  | 'store-connector'

export type LikhaPluginCategory = 'connector' | 'ai' | 'site-feature'
export type AiProviderId = 'chrome-nano' | 'openai' | 'anthropic' | 'gemini' | 'ollama'
export type AiFallbackProviderId = 'none' | 'openai' | 'anthropic' | 'gemini' | 'ollama'

export interface LikhaPluginManifest {
  id: LikhaPluginId
  name: string
  /** Fallback version shown while GitHub release metadata loads or when offline. */
  version: string
  category: LikhaPluginCategory
  /** GitHub `owner/repo` slug used to fetch live releases, tags, and changelogs. */
  githubRepo: string
  repoUrl: string
  author: string
  summary: string
  capabilities: string[]
  defaultEnabled: boolean
}

export interface InstalledPluginRecord {
  id: LikhaPluginId
  installedVersion: string
  installedAt: string
  enabled: boolean
  releaseNotes?: string
}

export interface AiPluginConfig {
  provider: AiProviderId
  fallbackProvider: AiFallbackProviderId
  apiKey: string
  model: string
  ollamaUrl: string
}

export const ENABLED_PLUGINS_STORAGE_KEY = 'likha-enabled-plugins-v1'
export const INSTALLED_PLUGINS_STORAGE_KEY = 'likha-installed-plugins-v1'
export const AI_CONFIG_STORAGE_KEY = 'likha-ai-plugin-config-v1'

/** Canonical catalog of official Likha Web plugins and their standalone GitHub repositories. */
export const LIKHA_PLUGIN_CATALOG: readonly LikhaPluginManifest[] = [
  {
    id: 'search-connector',
    name: 'Client-Side Site Search',
    version: '0.1.0',
    category: 'site-feature',
    githubRepo: 'GetLikha/likha-plugin-search',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-search',
    author: 'GetLikha',
    summary: 'Generate a compact static search-index.json on export/publish for instant $0 site search across pages, products, CMS articles, contacts, and #hashtag targets.',
    capabilities: ['Static JSON Index ($0)', '#Hashtag Targeting', 'Anchor Jump Highlight'],
    defaultEnabled: false,
  },
  {
    id: 'store-connector',
    name: 'Zero-Backend Storefront & Cart',
    version: '0.1.0',
    category: 'site-feature',
    githubRepo: 'GetLikha/likha-plugin-store',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-store',
    author: 'GetLikha',
    summary: 'Add a Product / Menu catalog right in the editor with Stripe Payment Links, PayMongo, PayPal cart upload, Shopify permalinks, and optional shopping cart ($0 backend).',
    capabilities: ['Product & Menu Presets', 'Stripe / PayMongo / PayPal', 'Optional Cart Drawer'],
    defaultEnabled: false,
  },
  {
    id: 'ai-connector',
    name: 'AI Website Assistant',
    version: '0.1.1',
    category: 'ai',
    githubRepo: 'GetLikha/likha-plugin-ai',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-ai',
    author: 'GetLikha',
    summary: 'Prompt AI to edit text, restyle elements, or generate sections directly in the editor. Prioritizes Chrome’s built-in local Gemini Nano ($0), with optional BYOK providers.',
    capabilities: ['Chrome Gemini Nano ($0)', 'ChatGPT / Claude / Gemini', 'Local Ollama'],
    defaultEnabled: false,
  },
  {
    id: 'silex-connector',
    name: 'Silex V3 Connector',
    version: '0.1.0',
    category: 'connector',
    githubRepo: 'GetLikha/likha-plugin-silex',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-silex',
    author: 'GetLikha',
    summary: 'Import Silex V3 website.json projects into Likha Web and export Likha Web sites back to Silex V3 format with compatibility warnings.',
    capabilities: ['Import Silex V3', 'Export Silex V3', 'Compatibility Report'],
    defaultEnabled: false,
  },
  {
    id: 'grapesjs-connector',
    name: 'GrapesJS Connector',
    version: '0.1.0',
    category: 'connector',
    githubRepo: 'GetLikha/likha-plugin-grapesjs',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-grapesjs',
    author: 'GetLikha',
    summary: 'Bidirectional import and portable export for upstream GrapesJS ProjectData JSON, explicitly accounting for Likha-specific extensions.',
    capabilities: ['Import GrapesJS', 'Export GrapesJS', 'Token & CSS Inlining'],
    defaultEnabled: false,
  },
  {
    id: 'penpot-connector',
    name: 'Penpot Importer',
    version: '0.1.0',
    category: 'connector',
    githubRepo: 'GetLikha/likha-plugin-penpot',
    repoUrl: 'https://github.com/GetLikha/likha-plugin-penpot',
    author: 'GetLikha',
    summary: 'Translate Penpot .penpot archives and JSON artboards directly into editable Likha Web pages, Flex/Grid layouts, typography, and design tokens.',
    capabilities: ['Import .penpot ZIP', 'Import Penpot JSON', 'Layout & Token Mapping'],
    defaultEnabled: false,
  },
]

const VALID_PLUGIN_IDS = new Set<LikhaPluginId>(LIKHA_PLUGIN_CATALOG.map(p => p.id))
const VALID_AI_PROVIDERS = new Set<AiProviderId>(['chrome-nano', 'openai', 'anthropic', 'gemini', 'ollama'])
const VALID_AI_FALLBACKS = new Set<AiFallbackProviderId>(['none', 'openai', 'anthropic', 'gemini', 'ollama'])

function resolveStorage(storage?: Pick<Storage, 'getItem'>): Pick<Storage, 'getItem'> | undefined {
  return storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
}

function saveInstalledMap(
  map: Record<string, InstalledPluginRecord>,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    store?.setItem(INSTALLED_PLUGINS_STORAGE_KEY, JSON.stringify(map))
    const enabledIds = Object.values(map).filter(r => r.enabled).map(r => r.id)
    store?.setItem(ENABLED_PLUGINS_STORAGE_KEY, JSON.stringify(enabledIds))
  } catch {
    // Storage may be unavailable in private browsing; ignore quota errors.
  }
}

/** Reads all explicitly installed plugins (empty map on a fresh browser — opt-in by default). */
export function readInstalledPlugins(storage?: Pick<Storage, 'getItem'>): Record<string, InstalledPluginRecord> {
  try {
    const store = resolveStorage(storage)
    const raw = store?.getItem(INSTALLED_PLUGINS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, Partial<InstalledPluginRecord>>
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const clean: Record<string, InstalledPluginRecord> = {}
    for (const [key, rec] of Object.entries(parsed)) {
      if (!VALID_PLUGIN_IDS.has(key as LikhaPluginId) || !rec || typeof rec !== 'object') continue
      clean[key] = {
        id: key as LikhaPluginId,
        installedVersion: typeof rec.installedVersion === 'string' && rec.installedVersion.trim()
          ? rec.installedVersion.trim().slice(0, 32)
          : '0.1.0',
        installedAt: typeof rec.installedAt === 'string' ? rec.installedAt : new Date().toISOString(),
        enabled: Boolean(rec.enabled),
        releaseNotes: typeof rec.releaseNotes === 'string' ? rec.releaseNotes.slice(0, 4000) : undefined,
      }
    }
    return clean
  } catch {
    return {}
  }
}

/** Checks whether a specific plugin has been explicitly installed by the user. */
export function isPluginInstalled(id: LikhaPluginId, storage?: Pick<Storage, 'getItem'>): boolean {
  return Boolean(readInstalledPlugins(storage)[id])
}

/** Installs (or updates) a plugin record with its GitHub release version and enables it. */
export function installPlugin(
  id: LikhaPluginId,
  version: string,
  releaseNotes?: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): InstalledPluginRecord {
  const map = readInstalledPlugins(storage)
  const existing = map[id]
  const record: InstalledPluginRecord = {
    id,
    installedVersion: version.replace(/^v/i, '').trim() || '0.1.0',
    installedAt: new Date().toISOString(),
    enabled: existing ? existing.enabled : true,
    releaseNotes: releaseNotes?.slice(0, 4000),
  }
  map[id] = record
  saveInstalledMap(map, storage)
  return record
}

/** Uninstalls a plugin completely and disables its features. */
export function uninstallPlugin(
  id: LikhaPluginId,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): Record<string, InstalledPluginRecord> {
  const map = readInstalledPlugins(storage)
  delete map[id]
  saveInstalledMap(map, storage)
  return map
}

/** Returns the set of plugins that are BOTH installed and enabled (empty by default). */
export function readEnabledPlugins(storage?: Pick<Storage, 'getItem'>): Set<LikhaPluginId> {
  const installed = readInstalledPlugins(storage)
  const enabled = new Set<LikhaPluginId>()
  for (const rec of Object.values(installed)) {
    if (rec.enabled) enabled.add(rec.id)
  }
  return enabled
}

/** Checks whether a specific optional plugin is currently installed and enabled. */
export function isPluginEnabled(id: LikhaPluginId, storage?: Pick<Storage, 'getItem'>): boolean {
  return readEnabledPlugins(storage).has(id)
}

/**
 * Enables or disables a plugin. Enabling an uninstalled plugin installs it at
 * its catalog version so programmatic toggles remain consistent.
 */
export function setPluginEnabled(
  id: LikhaPluginId,
  enabled: boolean,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): Set<LikhaPluginId> {
  const map = readInstalledPlugins(storage)
  if (!map[id]) {
    if (!enabled) return readEnabledPlugins(storage)
    const manifest = LIKHA_PLUGIN_CATALOG.find(p => p.id === id)
    map[id] = {
      id,
      installedVersion: manifest?.version ?? '0.1.0',
      installedAt: new Date().toISOString(),
      enabled: true,
    }
  } else {
    map[id].enabled = enabled
  }
  saveInstalledMap(map, storage)
  return readEnabledPlugins(storage)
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
    const store = resolveStorage(storage)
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
