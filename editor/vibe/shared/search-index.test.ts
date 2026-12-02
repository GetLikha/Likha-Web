/**
 * @fileoverview Unit tests for the pure Client-Side Site Search indexer,
 * `#hashtag` parser, and weighted query engine (`editor/vibe/shared/search-index.ts`).
 */
import {
  buildSearchIndex,
  defaultSearchConfig,
  parseHashtags,
  querySearchIndex,
  validateSearchConfig,
} from './search-index'
import { LIKHA_SEARCH_JS } from '../search-runtime'

describe('Client-Side Site Search Indexer & #Hashtag Engine', () => {
  test('parseHashtags extracts lowercase tags and ignores CSS hex colors', () => {
    expect(parseHashtags('Fresh #Coffee, #Cold-Brew in #ce1126 and #fff!')).toEqual(['coffee', 'cold-brew'])
    expect(parseHashtags('coffee, pastry #bestseller', false)).toEqual(['coffee', 'pastry', 'bestseller'])
  })

  test('buildSearchIndex indexes pages, tagged sections, contacts, CMS articles, and products while respecting exclusions', () => {
    const index = buildSearchIndex({
      pages: [
        {
          file: 'index.html',
          title: 'Likha Cafe',
          description: 'Artisan coffee and pastries',
          html: `
            <nav data-likha-search="exclude"><a href="index.html">SecretNavNoise</a></nav>
            <section id="menu" data-likha-tags="#coffee #breakfast" data-likha-search-target="#morning-menu">
              <h2>Morning Menu</h2>
              <p>Freshly roasted espresso and butter croissants.</p>
            </section>
            <section id="contact">
              <h2>Contact Us</h2>
              <a href="mailto:hello@likhacafe.test">hello@likhacafe.test</a>
              <a href="tel:+639171234567">+639171234567</a>
            </section>
          `,
        },
      ],
      cms: {
        version: 1,
        collections: [{
          id: 'blog',
          name: 'Journal',
          entries: [
            {
              id: 'e1', title: 'Pour-Over Brewing Guide', slug: 'pour-over',
              summary: 'How to brew #coffee at home.', body: 'Use 92C water.', image: '', published: true,
            },
            {
              id: 'e2', title: 'Unpublished Draft', slug: 'draft-post',
              summary: 'Should never be indexed', body: '', image: '', published: false,
            },
          ],
        }],
      },
      products: [
        {
          id: 'p1', slug: 'iced-spanish-latte', name: 'Iced Spanish Latte',
          sku: 'CAFE-001', category: 'Coffee', priceFormatted: '₱180.00',
          description: 'Sweet creamy espresso #iced #bestseller', tags: ['coffee', 'iced'],
          variants: ['12oz', '16oz'], pageFile: 'shop.html',
        },
      ],
    })

    expect(index.documents.some(d => d.excerpt.includes('SecretNavNoise'))).toBe(false)
    expect(index.documents.some(d => d.title === 'Unpublished Draft')).toBe(false)
    expect(index.documents.find(d => d.kind === 'section' && d.title === 'Morning Menu')?.url).toBe('index.html#morning-menu')
    expect(index.documents.find(d => d.kind === 'contact')?.excerpt).toContain('hello@likhacafe.test')
    expect(index.documents.find(d => d.kind === 'article')?.url).toBe('cms-blog-pour-over.html')
    expect(index.documents.find(d => d.kind === 'product')?.url).toBe('shop.html#product-iced-spanish-latte')
    expect(index.tags).toEqual(expect.arrayContaining(['coffee', 'breakfast', 'iced', 'bestseller', 'contact']))

    const hashHits = querySearchIndex(index, '#iced latte')
    expect(hashHits).toHaveLength(1)
    expect(hashHits[0].document.kind).toBe('product')

    const contactHits = querySearchIndex(index, 'hello@likhacafe.test')
    expect(contactHits[0].document.kind).toBe('contact')
  })

  test('validateSearchConfig enforces bounds and rejects malformed configs', () => {
    expect(() => validateSearchConfig(defaultSearchConfig())).not.toThrow()
    expect(() => validateSearchConfig({ ...defaultSearchConfig(), maxResults: 100 })).toThrow()
    expect(() => validateSearchConfig({ version: 2 })).toThrow()
  })

  test('static search runtime contains zero unsafe DOM/eval primitives', () => {
    expect(LIKHA_SEARCH_JS).not.toMatch(/\b(?:eval|Function|innerHTML|outerHTML|document\.write|document\.cookie)\b/)
  })
})
