/**
 * @fileoverview Centralized feature-flag configuration for Likha Web.
 *
 * Intentionally DOM-free so both the browser editor (`editor/vibe/`) and the
 * Cloudflare Worker (`server/vibe/`) enforce the exact same default-disabled
 * boundaries for frozen platform features during Core Stabilization (Phases 1–7).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export interface FeatureFlags {
  /** Dedicated /plugins marketplace, GitHub release sync, and editor Plugins tab. */
  pluginMarketplace: boolean
  /** Floating AI Website Assistant (Chrome Gemini Nano / BYOK). */
  aiAssistant: boolean
  /** Zero-Backend Storefront catalog, payment links, and cart drawer. */
  storefront: boolean
  /** Client-Side Site Search index, runtime, and #hashtag inspector controls. */
  siteSearch: boolean
  /** Multi-user collaboration rooms, live presence, invites, and chat. */
  collaboration: boolean
  /** Multi-user organizations, org workspace switcher, and org member roles. */
  organizations: boolean
  /** Direct cloud publishing to GitHub Pages and Cloudflare Pages. */
  directPublishing: boolean
  /** Experimental Penpot .penpot / JSON importer. */
  penpotImporter: boolean
}

export type FeatureFlagName = keyof FeatureFlags

/**
 * Default flags during Core Stabilization (Phases 1–7):
 * every frozen platform/experimental system is disabled by default.
 */
export const DEFAULT_FEATURE_FLAGS: Readonly<FeatureFlags> = Object.freeze({
  pluginMarketplace: false,
  aiAssistant: false,
  storefront: false,
  siteSearch: false,
  collaboration: false,
  organizations: false,
  directPublishing: false,
  penpotImporter: false,
})

const ENV_KEY_BY_FLAG: Readonly<Record<FeatureFlagName, string>> = Object.freeze({
  pluginMarketplace: 'ENABLE_PLUGIN_MARKETPLACE',
  aiAssistant: 'ENABLE_AI_ASSISTANT',
  storefront: 'ENABLE_STOREFRONT',
  siteSearch: 'ENABLE_SITE_SEARCH',
  collaboration: 'ENABLE_COLLABORATION',
  organizations: 'ENABLE_ORGANIZATIONS',
  directPublishing: 'ENABLE_DIRECT_PUBLISHING',
  penpotImporter: 'ENABLE_PENPOT_IMPORTER',
})

function parseTruthyEnv(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const normalized = value.trim().toLowerCase()
  return normalized === 'true' || normalized === '1'
}

/**
 * Resolves feature flags from an optional environment map (e.g., Cloudflare Worker `Env`).
 * Unspecified or non-truthy entries remain `false` (default-disabled).
 */
export function resolveFeatureFlags(env?: Record<string, unknown>): Readonly<FeatureFlags> {
  if (!env) return DEFAULT_FEATURE_FLAGS
  return Object.freeze({
    pluginMarketplace: parseTruthyEnv(env[ENV_KEY_BY_FLAG.pluginMarketplace]),
    aiAssistant: parseTruthyEnv(env[ENV_KEY_BY_FLAG.aiAssistant]),
    storefront: parseTruthyEnv(env[ENV_KEY_BY_FLAG.storefront]),
    siteSearch: parseTruthyEnv(env[ENV_KEY_BY_FLAG.siteSearch]),
    collaboration: parseTruthyEnv(env[ENV_KEY_BY_FLAG.collaboration]),
    organizations: parseTruthyEnv(env[ENV_KEY_BY_FLAG.organizations]),
    directPublishing: parseTruthyEnv(env[ENV_KEY_BY_FLAG.directPublishing]),
    penpotImporter: parseTruthyEnv(env[ENV_KEY_BY_FLAG.penpotImporter]),
  })
}

/**
 * Checks whether a given feature flag is active in the provided flag set
 * (defaults to `DEFAULT_FEATURE_FLAGS`).
 */
export function isFeatureEnabled(
  flag: FeatureFlagName,
  flags: Readonly<FeatureFlags> = DEFAULT_FEATURE_FLAGS,
): boolean {
  return Boolean(flags[flag])
}
