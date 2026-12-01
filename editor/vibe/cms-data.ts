/**
 * @fileoverview Pure CMS data schema, validation, and static HTML renderers.
 *
 * Imported by both the browser editor (`editor/vibe/cms.ts`) and the Cloudflare
 * Worker (`server/vibe/projects.ts`) to validate `vibeCms` payloads identically.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import { escapeHtml } from './shared/security'
export interface CmsEntry {
  id: string
  title: string
  slug: string
  summary: string
  body: string
  image: string
  published: boolean
}
export interface CmsCollection { id: string; name: string; entries: CmsEntry[] }
export interface CmsData { version: 1; collections: CmsCollection[] }
export const emptyCms = (): CmsData => ({ version: 1, collections: [] })
export function validateCms(value: unknown): asserts value is CmsData {
  const data = value as CmsData
  if (!data || data.version !== 1 || !Array.isArray(data.collections) || data.collections.length > 20) throw new Error('Unsupported CMS data. Up to twenty collections are supported.')
  const collectionIds = new Set<string>()
  let total = 0
  for (const collection of data.collections) {
    if (!collection || typeof collection.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(collection.id) || collectionIds.has(collection.id)) throw new Error('Invalid or duplicate collection ID.')
    collectionIds.add(collection.id)
    if (typeof collection.name !== 'string' || !collection.name.trim() || collection.name.length > 80 || !Array.isArray(collection.entries)) throw new Error('Invalid collection name or entries.')
    const slugs = new Set<string>()
    const ids = new Set<string>()
    for (const entry of collection.entries) {
      if (++total > 200) throw new Error('This local CMS supports up to 200 entries across collections.')
      if (!entry || typeof entry.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(entry.id) || ids.has(entry.id)) throw new Error('Invalid or duplicate entry ID.')
      ids.add(entry.id)
      if (typeof entry.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug) || entry.slug.length > 48 || slugs.has(entry.slug)) throw new Error('Use a unique URL slug containing lowercase letters, numbers and hyphens, up to 48 characters.')
      slugs.add(entry.slug)
      for (const [key, max] of [['title', 120], ['summary', 400], ['body', 20000], ['image', 1500000]] as const) {
        if (typeof entry[key] !== 'string' || entry[key].length > max) throw new Error(`CMS ${key} must be text within its size limit.`)
      }
      if (!entry.title.trim() || typeof entry.published !== 'boolean') throw new Error('Each entry needs a title and a draft/published state.')
      if (entry.image && !/^data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+$/i.test(entry.image)) {
        try { if (new URL(entry.image).protocol !== 'https:') throw new Error() }
        catch { throw new Error('CMS images must use HTTPS or an imported raster image.') }
      }
    }
  }
}
export function cmsPageId(collection: CmsCollection, entry: CmsEntry): string {
  // Collection prefix plus a validated human-readable slug; collisions are rejected before mutation.
  return `cms-${collection.id.slice(0, 8)}-${entry.slug}`
}
/** Escapes plain text for safe HTML interpolation inside generated CMS markup. */
export const escapeText = escapeHtml
export function collectionHtml(collection: CmsCollection): string {
  const entries = collection.entries.filter(entry => entry.published)
  return `<section class="wrap"><p class="eyebrow">${escapeText(collection.name)}</p><h2>${escapeText(collection.name)}</h2><div class="grid">${entries.map(entry => `<article class="card">${entry.image ? `<img src="${escapeText(entry.image)}" alt="${escapeText(entry.title)}">` : ''}<h3>${escapeText(entry.title)}</h3><p>${escapeText(entry.summary)}</p><a href="${cmsPageId(collection, entry)}.html">Read ${escapeText(entry.title)}</a></article>`).join('') || '<p>No published entries yet. Add content in the CMS panel.</p>'}</div></section>`
}
export function entryHtml(collection: CmsCollection, entry: CmsEntry): string {
  return `<main class="wrap cms-article"><p class="eyebrow">${escapeText(collection.name)}</p><h1>${escapeText(entry.title)}</h1><p class="lead">${escapeText(entry.summary)}</p>${entry.image ? `<img src="${escapeText(entry.image)}" alt="${escapeText(entry.title)}">` : ''}${entry.body.split(/\n\s*\n/).filter(Boolean).map(paragraph => `<p>${escapeText(paragraph).replace(/\n/g, '<br>')}</p>`).join('')}<p><a href="index.html">Back to home</a></p></main>`
}
