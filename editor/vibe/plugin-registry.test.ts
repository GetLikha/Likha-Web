/**
 * @fileoverview Unit tests for the opt-in plugin lifecycle (`plugin-host.ts`)
 * and GitHub Releases version sync / search filtering (`plugin-registry.ts`).
 */
import {
  installPlugin,
  isPluginEnabled,
  isPluginInstalled,
  LIKHA_PLUGIN_CATALOG,
  readEnabledPlugins,
  readInstalledPlugins,
  setPluginEnabled,
  uninstallPlugin,
} from './plugin-host'
import {
  compareSemver,
  fetchGitHubPluginReleases,
  filterPluginCatalog,
  hasNewerRelease,
} from './plugin-registry'

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>()
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v) },
  }
}

describe('Plugin Marketplace Lifecycle & GitHub Release Sync', () => {
  test('plugins are NOT installed or enabled by default', () => {
    const store = memoryStorage()
    expect(LIKHA_PLUGIN_CATALOG.every(p => p.defaultEnabled === false)).toBe(true)
    expect(Object.keys(readInstalledPlugins(store))).toHaveLength(0)
    expect(readEnabledPlugins(store).size).toBe(0)
    expect(isPluginInstalled('search-connector', store)).toBe(false)
    expect(isPluginEnabled('store-connector', store)).toBe(false)
  })

  test('explicit install, disable, re-enable, and uninstall lifecycle works cleanly', () => {
    const store = memoryStorage()
    installPlugin('search-connector', 'v0.1.0', 'Initial release', store)
    expect(isPluginInstalled('search-connector', store)).toBe(true)
    expect(isPluginEnabled('search-connector', store)).toBe(true)
    expect(readInstalledPlugins(store)['search-connector'].installedVersion).toBe('0.1.0')

    setPluginEnabled('search-connector', false, store)
    expect(isPluginInstalled('search-connector', store)).toBe(true)
    expect(isPluginEnabled('search-connector', store)).toBe(false)

    uninstallPlugin('search-connector', store)
    expect(isPluginInstalled('search-connector', store)).toBe(false)
    expect(isPluginEnabled('search-connector', store)).toBe(false)
  })

  test('compareSemver and hasNewerRelease detect available GitHub updates', () => {
    expect(compareSemver('v0.2.0', '0.1.9')).toBe(1)
    expect(compareSemver('0.1.0', 'v0.1.0')).toBe(0)
    expect(hasNewerRelease('0.1.0', '0.1.1')).toBe(true)
    expect(hasNewerRelease('0.1.1', '0.1.1')).toBe(false)
  })

  test('fetchGitHubPluginReleases parses GitHub releases and caches results', async () => {
    const store = memoryStorage()
    let calls = 0
    const mockFetch = (async () => {
      calls += 1
      return {
        ok: true,
        json: async () => [
          { tag_name: 'v0.2.0', name: 'v0.2.0', body: 'Added #hashtag boosts', published_at: '2026-12-01T00:00:00Z', html_url: 'https://github.com/GetLikha/likha-plugin-search/releases/tag/v0.2.0' },
          { tag_name: 'v0.1.0', name: 'v0.1.0', body: 'Initial', published_at: '2026-11-01T00:00:00Z', html_url: 'https://github.com/GetLikha/likha-plugin-search/releases/tag/v0.1.0' },
        ],
      }
    }) as unknown as typeof fetch

    const first = await fetchGitHubPluginReleases('GetLikha/likha-plugin-search', '0.1.0', { fetchImpl: mockFetch, storage: store })
    expect(first.latestVersion).toBe('0.2.0')
    expect(first.releases).toHaveLength(2)
    expect(first.source).toBe('github')
    expect(calls).toBe(1)

    const second = await fetchGitHubPluginReleases('GetLikha/likha-plugin-search', '0.1.0', { fetchImpl: mockFetch, storage: store })
    expect(second.source).toBe('cache')
    expect(calls).toBe(1)
  })

  test('filterPluginCatalog searches across name, capabilities, and installed filter', () => {
    const installed = new Set(['store-connector'])
    expect(filterPluginCatalog(LIKHA_PLUGIN_CATALOG, 'paymongo', 'all', installed).map(p => p.id)).toEqual(['store-connector'])
    expect(filterPluginCatalog(LIKHA_PLUGIN_CATALOG, '', 'installed', installed).map(p => p.id)).toEqual(['store-connector'])
    expect(filterPluginCatalog(LIKHA_PLUGIN_CATALOG, '#hashtag', 'site-feature', installed).map(p => p.id)).toEqual(['search-connector'])
  })
})
