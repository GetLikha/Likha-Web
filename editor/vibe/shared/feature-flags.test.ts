import {
  DEFAULT_FEATURE_FLAGS,
  FeatureFlagName,
  isFeatureEnabled,
  resolveFeatureFlags,
} from './feature-flags'

describe('Centralized feature flags (Core Stabilization freeze)', () => {
  const allFrozenFlags: FeatureFlagName[] = [
    'pluginMarketplace',
    'aiAssistant',
    'storefront',
    'siteSearch',
    'collaboration',
    'organizations',
    'directPublishing',
    'penpotImporter',
  ]

  test('all frozen platform features are disabled by default', () => {
    for (const flag of allFrozenFlags) {
      expect(DEFAULT_FEATURE_FLAGS[flag]).toBe(false)
      expect(isFeatureEnabled(flag)).toBe(false)
    }
    expect(Object.isFrozen(DEFAULT_FEATURE_FLAGS)).toBe(true)
  })

  test('resolveFeatureFlags returns all-false when env is empty or has invalid values', () => {
    const empty = resolveFeatureFlags({})
    const bogus = resolveFeatureFlags({
      ENABLE_COLLABORATION: 'yes',
      ENABLE_ORGANIZATIONS: 'false',
      ENABLE_DIRECT_PUBLISHING: '0',
      ENABLE_PLUGIN_MARKETPLACE: '',
    })
    for (const flag of allFrozenFlags) {
      expect(empty[flag]).toBe(false)
      expect(bogus[flag]).toBe(false)
    }
  })

  test('resolveFeatureFlags enables only explicitly opted-in flags via "true" or "1"', () => {
    const resolved = resolveFeatureFlags({
      ENABLE_COLLABORATION: 'true',
      ENABLE_ORGANIZATIONS: '1',
      ENABLE_DIRECT_PUBLISHING: 'TRUE',
    })
    expect(resolved.collaboration).toBe(true)
    expect(resolved.organizations).toBe(true)
    expect(resolved.directPublishing).toBe(true)
    expect(resolved.pluginMarketplace).toBe(false)
    expect(resolved.aiAssistant).toBe(false)
    expect(resolved.storefront).toBe(false)
    expect(resolved.siteSearch).toBe(false)
    expect(resolved.penpotImporter).toBe(false)
  })
})
