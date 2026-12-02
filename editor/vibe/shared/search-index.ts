/**
 * @fileoverview Pure, DOM-free client-side site search indexer, `#hashtag`
 * parser, and weighted query engine for Likha Web.
 *
 * Shared by the browser exporter (`editor/vibe/site-export.ts`), the standalone
 * `GetLikha/likha-plugin-search` package, and Worker validation (`server/vibe/projects.ts`).
 * Produces a compact `assets/search-index.json` (<= 256 KiB) with zero backend cost.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { CmsData } from '../cms-data'
import { cmsPageId } from '../cms-data'

export type SearchDocKind = 'page' | 'section' | 'article' | 'product' | 'contact'

export interface SearchDocument {
  id: string
  kind: SearchDocKind
  title: string
  /** Relative static site target, e.g. `index.html#menu` or `cms-blog-hello.html`. */
  url: string
  excerpt: string
  /** Normalized lowercase hashtag names without the leading `#`. */
  tags: string[]
  category?: string
  price?: string
  sku?: string
  keywords?: string
}

export interface SearchIndexData {
  version: 1
  generatedAt: string
  /** Sorted list of unique hashtags available across the site for filter pills. */
  tags: string[]
  documents: SearchDocument[]
}

export interface SearchConfig {
  version: 1
  enabled: boolean
  placeholder: string
  includeInlineHashtags: boolean
  maxResults: number
}

export interface SearchablePageInput {
  file: string
  title: string
  description?: string
  html: string
}

export interface SearchableProductInput {
  id: string
  slug: string
  name: string
  sku?: string
  category?: string
  priceFormatted: string
  description: string
  tags: string[]
  variants?: string[]
  pageFile?: string
}

export interface SearchIndexInput {
  pages: SearchablePageInput[]
  cms?: CmsData
  products?: SearchableProductInput[]
  includeInlineHashtags?: boolean
  generatedAt?: string
}

export interface SearchHit {
  document: SearchDocument
  score: number
  matchedTags: string[]
}

export const MAX_SEARCH_INDEX_BYTES = 256 * 1024
export const MAX_SEARCH_DOCUMENTS = 500
const HEX_COLOR_RE = /^[0-9a-f]{3}(?:[0-9a-f]{3})?$/i

/** Returns default per-project site search configuration. */
export function defaultSearchConfig(): SearchConfig {
  return {
    version: 1,
    enabled: false,
    placeholder: 'Search pages, products, #tags…',
    includeInlineHashtags: true,
    maxResults: 12,
  }
}

/** Validates optional `project.vibeSearch` settings symmetrically on browser & Worker. */
export function validateSearchConfig(value: unknown): asserts value is SearchConfig {
  const cfg = value as SearchConfig
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.version !== 1) {
    throw new Error('Unsupported site search configuration.')
  }
  if (typeof cfg.enabled !== 'boolean' || typeof cfg.includeInlineHashtags !== 'boolean') {
    throw new Error('Site search flags must be boolean values.')
  }
  if (typeof cfg.placeholder !== 'string' || cfg.placeholder.length > 120) {
    throw new Error('Site search placeholder must be 120 characters or fewer.')
  }
  if (typeof cfg.maxResults !== 'number' || !Number.isInteger(cfg.maxResults) || cfg.maxResults < 1 || cfg.maxResults > 50) {
    throw new Error('Site search maxResults must be an integer between 1 and 50.')
  }
}

/**
 * Extracts normalized lowercase hashtag slugs (without `#`) from free text or
 * comma/space-separated `data-likha-tags` attributes. Ignores CSS hex colors.
 */
export function parseHashtags(raw: string, requireHashPrefix = true): string[] {
  if (!raw || typeof raw !== 'string') return []
  const found = new Set<string>()
  const pattern = requireHashPrefix
    ? /(?:^|[\s,;(])#([a-z][a-z0-9-]{1,31})\b/gi
    : /(?:^|[\s,;])#?([a-z][a-z0-9-]{1,31})\b/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(raw)) !== null) {
    const slug = match[1].toLowerCase()
    if (!HEX_COLOR_RE.test(slug)) found.add(slug)
  }
  return [...found]
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, '\'')
    .replace(/\s+/g, ' ')
    .trim()
}

function clampText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1).trimEnd()}…` : clean
}

function attrValue(attrs: string, name: string): string {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')
  const m = re.exec(attrs)
  return (m?.[1] ?? m?.[2] ?? '').trim()
}

function slugAnchor(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
}

function normalizeAnchorUrl(pageFile: string, target: string): string {
  const clean = target.trim()
  if (!clean) return pageFile
  if (clean.startsWith('#')) return `${pageFile}${clean}`
  return `${pageFile}#${slugAnchor(clean)}`
}

/**
 * Strips regions explicitly marked `data-likha-search="exclude"` so decorative
 * chrome or navbars do not pollute search results.
 */
function removeExcludedBlocks(html: string): string {
  return html.replace(
    /<(section|div|header|footer|nav|aside|article)\b[^>]*\bdata-likha-search\s*=\s*(?:"exclude"|'exclude')[^>]*>[\s\S]*?<\/\1>/gi,
    ' ',
  )
}

/** Builds a compact, static JSON search index across all site content sources. */
export function buildSearchIndex(input: SearchIndexInput): SearchIndexData {
  const includeInline = input.includeInlineHashtags !== false
  const docs: SearchDocument[] = []
  const seenIds = new Set<string>()
  const allTags = new Set<string>()

  const pushDoc = (doc: SearchDocument) => {
    if (docs.length >= MAX_SEARCH_DOCUMENTS || seenIds.has(doc.id)) return
    const uniqueTags = [...new Set(doc.tags.map(t => t.toLowerCase()).filter(Boolean))].slice(0, 12)
    uniqueTags.forEach(t => allTags.add(t))
    seenIds.add(doc.id)
    docs.push({
      ...doc,
      title: clampText(doc.title, 120),
      excerpt: clampText(doc.excerpt, 240),
      tags: uniqueTags,
    })
  }

  // 1. Index pages, tagged sections/headings, and contact details.
  for (const page of input.pages) {
    const cleanHtml = removeExcludedBlocks(page.html)
    const plainBody = stripTags(cleanHtml)
    const pageTags = includeInline ? parseHashtags(`${page.title} ${page.description ?? ''} ${plainBody}`) : []

    pushDoc({
      id: `page:${page.file}`,
      kind: 'page',
      title: page.title || page.file.replace(/\.html$/i, ''),
      url: page.file,
      excerpt: page.description?.trim() || plainBody,
      tags: pageTags,
    })

    // Tagged containers (`data-likha-tags` or `<section id="...">`)
    const sectionRe = /<(section|article|div)\b([^>]*)>([\s\S]*?)<\/\1>/gi
    let secMatch: RegExpExecArray | null
    let secIdx = 0
    while ((secMatch = sectionRe.exec(cleanHtml)) !== null) {
      const attrs = secMatch[2]
      const inner = secMatch[3]
      const explicitTags = attrValue(attrs, 'data-likha-tags')
      const sectionId = attrValue(attrs, 'id')
      const customTarget = attrValue(attrs, 'data-likha-search-target')
      if (!explicitTags && !sectionId) continue

      const headingMatch = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(inner)
      const headingText = headingMatch ? stripTags(headingMatch[1]) : ''
      const text = stripTags(inner)
      if (!headingText && !explicitTags) continue

      const tags = [
        ...parseHashtags(explicitTags, false),
        ...(includeInline ? parseHashtags(text, true) : []),
      ]
      const anchor = customTarget || (sectionId ? `#${sectionId}` : '')
      pushDoc({
        id: `sec:${page.file}:${sectionId || ++secIdx}`,
        kind: 'section',
        title: headingText || (sectionId ? sectionId.replace(/[-_]+/g, ' ') : page.title),
        url: anchor ? normalizeAnchorUrl(page.file, anchor) : page.file,
        excerpt: text,
        tags,
      })
    }

    // Contact details: mailto:, tel:, and [data-likha-contact]
    const contacts = new Set<string>()
    for (const m of cleanHtml.matchAll(/href\s*=\s*["']mailto:([^"'?]+)["']/gi)) contacts.add(m[1].trim())
    for (const m of cleanHtml.matchAll(/href\s*=\s*["']tel:([^"']+)["']/gi)) contacts.add(m[1].trim())
    if (contacts.size) {
      const contactAnchor = /id\s*=\s*["']contact["']/i.test(cleanHtml) ? '#contact' : ''
      pushDoc({
        id: `contact:${page.file}`,
        kind: 'contact',
        title: `Contact — ${page.title}`,
        url: contactAnchor ? `${page.file}${contactAnchor}` : page.file,
        excerpt: [...contacts].join(' · '),
        tags: ['contact', ...pageTags.filter(t => t.includes('contact') || t.includes('support'))],
        keywords: [...contacts].join(' '),
      })
    }
  }

  // 2. Index published CMS articles.
  if (input.cms) {
    for (const col of input.cms.collections) {
      for (const entry of col.entries) {
        if (!entry.published) continue
        const entryText = `${entry.title} ${entry.summary} ${entry.body}`
        pushDoc({
          id: `article:${col.id}:${entry.id}`,
          kind: 'article',
          title: entry.title,
          url: `${cmsPageId(col, entry)}.html`,
          excerpt: entry.summary || entry.body,
          category: col.name,
          tags: [
            ...parseHashtags(col.name, false),
            ...(includeInline ? parseHashtags(entryText, true) : []),
          ],
        })
      }
    }
  }

  // 3. Index published Storefront products/menu items.
  for (const product of input.products ?? []) {
    const pageFile = product.pageFile || 'index.html'
    pushDoc({
      id: `product:${product.id}`,
      kind: 'product',
      title: product.name,
      url: `${pageFile}#product-${product.slug}`,
      excerpt: product.description,
      category: product.category || 'Product',
      price: product.priceFormatted,
      sku: product.sku || undefined,
      tags: [
        ...product.tags.flatMap(t => parseHashtags(t, false)),
        ...(product.category ? parseHashtags(product.category, false) : []),
        ...(includeInline ? parseHashtags(product.description, true) : []),
      ],
      keywords: [product.sku, product.category, ...(product.variants ?? [])].filter(Boolean).join(' '),
    })
  }

  const index: SearchIndexData = {
    version: 1,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    tags: [...allTags].sort(),
    documents: docs,
  }

  // Enforce strict 256 KiB static JSON budget for fast client-side loads.
  while (JSON.stringify(index).length > MAX_SEARCH_INDEX_BYTES && index.documents.length > 1) {
    index.documents.pop()
  }
  return index
}

/**
 * Executes a weighted client-side search supporting `#hashtag` filters and
 * free-text prefix/substring matching.
 */
export function querySearchIndex(
  index: SearchIndexData,
  rawQuery: string,
  options?: { kind?: SearchDocKind; limit?: number },
): SearchHit[] {
  const limit = Math.max(1, Math.min(50, options?.limit ?? 12))
  const trimmed = rawQuery.trim().toLowerCase()
  if (!trimmed) return []

  const requiredTags = parseHashtags(trimmed, true)
  const textQuery = trimmed.replace(/#[a-z0-9-]+/gi, ' ').replace(/\s+/g, ' ').trim()
  const terms = textQuery ? textQuery.split(' ').filter(t => t.length >= 1) : []

  const hits: SearchHit[] = []
  for (const doc of index.documents) {
    if (options?.kind && doc.kind !== options.kind) continue

    // Every explicit `#tag` in the query must match one of the document's tags (exact or prefix).
    const matchedTags: string[] = []
    let tagScore = 0
    let tagsSatisfied = true
    for (const req of requiredTags) {
      const exact = doc.tags.find(t => t === req)
      const prefix = !exact ? doc.tags.find(t => t.startsWith(req)) : undefined
      if (exact) {
        matchedTags.push(exact)
        tagScore += 50
      } else if (prefix) {
        matchedTags.push(prefix)
        tagScore += 25
      } else {
        tagsSatisfied = false
        break
      }
    }
    if (!tagsSatisfied) continue

    const title = doc.title.toLowerCase()
    const excerpt = doc.excerpt.toLowerCase()
    const meta = `${doc.category ?? ''} ${doc.sku ?? ''} ${doc.keywords ?? ''} ${doc.tags.join(' ')}`.toLowerCase()

    let textScore = 0
    if (terms.length) {
      let matchedAny = false
      for (const term of terms) {
        if (title === term) { textScore += 40; matchedAny = true }
        else if (title.startsWith(term)) { textScore += 30; matchedAny = true }
        else if (title.includes(term)) { textScore += 20; matchedAny = true }
        if (doc.tags.some(t => t === term || t.startsWith(term))) { textScore += 22; matchedAny = true }
        if (meta.includes(term)) { textScore += 16; matchedAny = true }
        if (excerpt.includes(term)) { textScore += 8; matchedAny = true }
      }
      if (!matchedAny) continue
    }

    const total = tagScore + textScore
    if (total > 0) hits.push({ document: doc, score: total, matchedTags })
  }

  return hits
    .sort((a, b) => b.score - a.score || a.document.title.localeCompare(b.document.title))
    .slice(0, limit)
}
