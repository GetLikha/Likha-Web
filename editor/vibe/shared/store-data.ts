/**
 * @fileoverview Pure, DOM-free zero-backend Storefront / Product Catalog schema,
 * region-aware default currency detection, validation, presets, HTML renderers,
 * and checkout URL/form builders.
 *
 * Shared by the browser editor (`editor/vibe/store.ts`), static exporter
 * (`editor/vibe/site-export.ts`), and Cloudflare Worker (`server/vibe/projects.ts`)
 * so `vibeStore` is validated identically on client and server.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { escapeHtml, isPrivateHost } from './security'

export type StoreCurrency = 'USD' | 'PHP' | 'EUR' | 'GBP' | 'SGD' | 'AUD' | 'CAD' | 'JPY'
export type StoreCheckoutMode = 'payment-links' | 'paypal-cart' | 'shopify-cart' | 'order-request'

export interface StoreCheckoutConfig {
  paypalBusiness?: string
  paypalSandbox?: boolean
  shopifyDomain?: string
  orderEmail?: string
  whatsappPhone?: string
}

export interface StoreProduct {
  id: string
  slug: string
  name: string
  sku: string
  category: string
  /** Integer minor units (e.g. 1995 = $19.95, or whole Yen for JPY). */
  priceCents: number
  compareAtCents?: number
  description: string
  image: string
  tags: string[]
  variants: string[]
  inStock: boolean
  published: boolean
  stripePaymentLink?: string
  paymongoLink?: string
  paypalLink?: string
  shopifyVariantId?: string
}

export interface StoreData {
  version: 1
  storeName: string
  currency: StoreCurrency
  cartEnabled: boolean
  checkoutMode: StoreCheckoutMode
  checkoutConfig: StoreCheckoutConfig
  products: StoreProduct[]
}

export interface CartLineItem {
  product: Pick<StoreProduct, 'id' | 'name' | 'sku' | 'priceCents' | 'shopifyVariantId'>
  variant?: string
  quantity: number
}

export const SUPPORTED_CURRENCIES: readonly StoreCurrency[] = ['USD', 'PHP', 'EUR', 'GBP', 'SGD', 'AUD', 'CAD', 'JPY']
const VALID_CURRENCIES = new Set<string>(SUPPORTED_CURRENCIES)
const VALID_MODES = new Set<string>(['payment-links', 'paypal-cart', 'shopify-cart', 'order-request'])
const CURRENCY_SYMBOLS: Record<StoreCurrency, string> = {
  USD: '$', PHP: '₱', EUR: '€', GBP: '£', SGD: 'S$', AUD: 'A$', CAD: 'C$', JPY: '¥',
}

const REGION_TO_CURRENCY: Record<string, StoreCurrency> = {
  PH: 'PHP', US: 'USD', GB: 'GBP', UK: 'GBP', SG: 'SGD', AU: 'AUD', CA: 'CAD', JP: 'JPY',
  DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', IE: 'EUR', PT: 'EUR', FI: 'EUR',
}

const TIMEZONE_TO_CURRENCY: Array<[RegExp, StoreCurrency]> = [
  [/^Asia\/Manila$/i, 'PHP'],
  [/^Asia\/Singapore$/i, 'SGD'],
  [/^Asia\/Tokyo$/i, 'JPY'],
  [/^Europe\/London$/i, 'GBP'],
  [/^Australia\//i, 'AUD'],
  [/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Montreal)/i, 'CAD'],
  [/^Europe\/(Berlin|Paris|Madrid|Rome|Amsterdam|Brussels|Vienna|Dublin|Lisbon|Helsinki)/i, 'EUR'],
  [/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage)/i, 'USD'],
]

/**
 * Detects the user's region from `Intl.DateTimeFormat` and `navigator.languages`
 * to pick the actual or closest supported currency. Safely falls back to `USD`
 * on any runtime error or unmapped region.
 */
export function detectDefaultCurrency(override?: { locale?: string; timeZone?: string; languages?: readonly string[] }): StoreCurrency {
  try {
    const resolved = typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function'
      ? Intl.DateTimeFormat().resolvedOptions()
      : { locale: '', timeZone: '' }
    const tz = override?.timeZone ?? resolved.timeZone ?? ''
    if (tz) {
      for (const [pattern, curr] of TIMEZONE_TO_CURRENCY) {
        if (pattern.test(tz)) return curr
      }
    }
    const locales: string[] = []
    if (override?.locale) locales.push(override.locale)
    if (override?.languages) locales.push(...override.languages)
    if (!override) {
      if (typeof navigator !== 'undefined') {
        if (Array.isArray(navigator.languages)) locales.push(...navigator.languages)
        if (navigator.language) locales.push(navigator.language)
      }
      if (resolved.locale) locales.push(resolved.locale)
    }

    for (const loc of locales) {
      const m = /[-_]([A-Z]{2})\b/i.exec(loc)
      if (m) {
        const mapped = REGION_TO_CURRENCY[m[1].toUpperCase()]
        if (mapped) return mapped
      }
    }
  } catch {
    return 'USD'
  }
  return 'USD'
}

/** Formats integer minor units for display (e.g. `1995, 'PHP'` -> `₱19.95`). */
export function formatPrice(priceCents: number, currency: StoreCurrency): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? '$'
  const safe = Math.max(0, Math.round(priceCents))
  if (currency === 'JPY') return `${sym}${Math.round(safe / 100).toLocaleString('en-US')}`
  return `${sym}${(safe / 100).toFixed(2)}`
}

/** Returns an empty Storefront catalog using region-detected currency (USD fallback). */
export function emptyStore(currency?: StoreCurrency): StoreData {
  return {
    version: 1,
    storeName: 'My Store',
    currency: currency ?? detectDefaultCurrency(),
    cartEnabled: true,
    checkoutMode: 'payment-links',
    checkoutConfig: {},
    products: [],
  }
}

/** One-click Cafe / Restaurant Menu preset for small businesses. */
export function createCafeMenuPreset(currency?: StoreCurrency): StoreData {
  const curr = currency ?? detectDefaultCurrency()
  const scale = curr === 'PHP' ? 100 : curr === 'JPY' ? 150 : 1
  return {
    version: 1,
    storeName: 'Likha Coffee & Bakery',
    currency: curr,
    cartEnabled: true,
    checkoutMode: 'order-request',
    checkoutConfig: { orderEmail: 'orders@example.com' },
    products: [
      {
        id: 'prod-spanish-latte', slug: 'iced-spanish-latte', name: 'Iced Spanish Latte',
        sku: 'CAFE-001', category: 'Coffee', priceCents: 450 * scale,
        description: 'Double-shot espresso over condensed milk and cold oat or dairy milk. #coffee #iced #bestseller',
        image: '', tags: ['coffee', 'iced', 'bestseller'], variants: ['12oz Regular', '16oz Large'],
        inStock: true, published: true,
      },
      {
        id: 'prod-matcha', slug: 'ceremonial-matcha-latte', name: 'Ceremonial Matcha Latte',
        sku: 'CAFE-002', category: 'Tea', priceCents: 500 * scale,
        description: 'First-harvest Uji matcha whisked to order with lightly sweetened milk. #tea #matcha #iced',
        image: '', tags: ['tea', 'matcha', 'iced'], variants: ['Hot', 'Iced'],
        inStock: true, published: true,
      },
      {
        id: 'prod-croissant', slug: 'butter-croissant', name: 'Flaky Butter Croissant',
        sku: 'BAKE-001', category: 'Pastry', priceCents: 350 * scale,
        description: 'Freshly laminated French-butter pastry baked every morning. #pastry #bakery #breakfast',
        image: '', tags: ['pastry', 'bakery', 'breakfast'], variants: ['Single', 'Box of 4'],
        inStock: true, published: true,
      },
    ],
  }
}

/** One-click Retail Store preset with SKUs, variants, and compare-at pricing. */
export function createRetailStorePreset(currency?: StoreCurrency): StoreData {
  const curr = currency ?? detectDefaultCurrency()
  const scale = curr === 'PHP' ? 50 : curr === 'JPY' ? 150 : 1
  return {
    version: 1,
    storeName: 'Likha Studio Shop',
    currency: curr,
    cartEnabled: true,
    checkoutMode: 'payment-links',
    checkoutConfig: {},
    products: [
      {
        id: 'prod-tote', slug: 'heavyweight-canvas-tote', name: 'Heavyweight Canvas Tote',
        sku: 'SHOP-101', category: 'Accessories', priceCents: 2400 * scale, compareAtCents: 2900 * scale,
        description: '14oz organic cotton tote with reinforced straps and inner laptop sleeve. #featured #bags',
        image: '', tags: ['featured', 'bags', 'cotton'], variants: ['Natural', 'Obsidian'],
        inStock: true, published: true,
      },
      {
        id: 'prod-tee', slug: 'studio-pocket-tee', name: 'Studio Pocket Tee',
        sku: 'SHOP-102', category: 'Apparel', priceCents: 3200 * scale,
        description: 'Relaxed-fit combed cotton tee pre-shrunk for everyday comfort. #apparel #featured',
        image: '', tags: ['apparel', 'featured'], variants: ['Small', 'Medium', 'Large'],
        inStock: true, published: true,
      },
    ],
  }
}

function validateAllowedHttpsUrl(raw: string, allowedHosts: string[], label: string): void {
  let parsed: URL
  try { parsed = new URL(raw) } catch { throw new Error(`${label} must be a valid HTTPS URL.`) }
  if (parsed.protocol !== 'https:' || isPrivateHost(parsed.hostname)) {
    throw new Error(`${label} must use a public HTTPS URL.`)
  }
  const host = parsed.hostname.toLowerCase()
  if (allowedHosts.length && !allowedHosts.some(h => host === h || host.endsWith(`.${h}`))) {
    throw new Error(`${label} must point to ${allowedHosts.join(' or ')}.`)
  }
}

/** Validates `project.vibeStore` symmetrically on browser and Cloudflare Worker. */
export function validateStore(value: unknown): asserts value is StoreData {
  const data = value as StoreData
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 1) {
    throw new Error('Unsupported store catalog data.')
  }
  if (typeof data.storeName !== 'string' || !data.storeName.trim() || data.storeName.length > 80) {
    throw new Error('Store name must be between 1 and 80 characters.')
  }
  if (!VALID_CURRENCIES.has(data.currency)) throw new Error('Unsupported store currency.')
  if (typeof data.cartEnabled !== 'boolean') throw new Error('cartEnabled must be a boolean.')
  if (!VALID_MODES.has(data.checkoutMode)) throw new Error('Unsupported checkout mode.')
  if (!data.checkoutConfig || typeof data.checkoutConfig !== 'object' || Array.isArray(data.checkoutConfig)) {
    throw new Error('Invalid checkout configuration.')
  }
  const cfg = data.checkoutConfig
  if (cfg.paypalBusiness !== undefined && cfg.paypalBusiness !== '') {
    if (typeof cfg.paypalBusiness !== 'string' || cfg.paypalBusiness.length > 120) {
      throw new Error('Invalid PayPal business email or merchant ID.')
    }
  }
  if (cfg.shopifyDomain !== undefined && cfg.shopifyDomain !== '') {
    if (typeof cfg.shopifyDomain !== 'string') throw new Error('Invalid Shopify store domain.')
    validateAllowedHttpsUrl(`https://${cfg.shopifyDomain.replace(/^https?:\/\//i, '')}`, [], 'Shopify store domain')
  }
  if (cfg.whatsappPhone !== undefined && cfg.whatsappPhone !== '') {
    if (typeof cfg.whatsappPhone !== 'string' || !/^\d{7,15}$/.test(cfg.whatsappPhone)) {
      throw new Error('WhatsApp phone must contain 7 to 15 digits (country code + number, no +).')
    }
  }
  if (cfg.orderEmail !== undefined && cfg.orderEmail !== '') {
    if (typeof cfg.orderEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.orderEmail) || cfg.orderEmail.length > 254) {
      throw new Error('Order request email must be a valid email address.')
    }
  }

  if (!Array.isArray(data.products) || data.products.length > 200) {
    throw new Error('Storefront supports up to 200 products.')
  }
  const ids = new Set<string>()
  const slugs = new Set<string>()
  for (const p of data.products) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('Invalid product entry.')
    if (typeof p.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(p.id) || ids.has(p.id)) {
      throw new Error('Invalid or duplicate product ID.')
    }
    ids.add(p.id)
    if (typeof p.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug) || p.slug.length > 48 || slugs.has(p.slug)) {
      throw new Error('Each product needs a unique lowercase slug (up to 48 chars).')
    }
    slugs.add(p.slug)
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 120) throw new Error('Product name must be 1-120 characters.')
    if (typeof p.sku !== 'string' || p.sku.length > 48) throw new Error('Product SKU must be 48 characters or fewer.')
    if (typeof p.category !== 'string' || p.category.length > 60) throw new Error('Product category must be 60 characters or fewer.')
    if (typeof p.description !== 'string' || p.description.length > 2000) throw new Error('Product description must be 2000 characters or fewer.')
    if (typeof p.priceCents !== 'number' || !Number.isInteger(p.priceCents) || p.priceCents < 0 || p.priceCents > 1000000000) {
      throw new Error('Product price must be a non-negative integer in minor units.')
    }
    if (p.compareAtCents !== undefined && (!Number.isInteger(p.compareAtCents) || p.compareAtCents < 0)) {
      throw new Error('Compare-at price must be a non-negative integer.')
    }
    if (typeof p.inStock !== 'boolean' || typeof p.published !== 'boolean') {
      throw new Error('Product stock and published flags must be booleans.')
    }
    if (!Array.isArray(p.tags) || p.tags.length > 12 || p.tags.some(t => typeof t !== 'string' || t.length > 32)) {
      throw new Error('Products support up to 12 hashtags (max 32 chars each).')
    }
    if (!Array.isArray(p.variants) || p.variants.length > 12 || p.variants.some(v => typeof v !== 'string' || v.length > 48)) {
      throw new Error('Products support up to 12 variants (max 48 chars each).')
    }
    if (p.image) {
      if (typeof p.image !== 'string' || p.image.length > 1500000) throw new Error('Product image exceeds size limit.')
      if (!/^data:image\/(png|jpeg|gif|webp);base64,[a-z\d+/=]+$/i.test(p.image)) {
        validateAllowedHttpsUrl(p.image, [], 'Product image')
      }
    }
    if (p.stripePaymentLink) validateAllowedHttpsUrl(p.stripePaymentLink, ['buy.stripe.com'], 'Stripe Payment Link')
    if (p.paymongoLink) validateAllowedHttpsUrl(p.paymongoLink, ['pm.link'], 'PayMongo Link')
    if (p.paypalLink) validateAllowedHttpsUrl(p.paypalLink, ['paypal.com', 'paypal.me'], 'PayPal Link')
    if (p.shopifyVariantId && !/^\d{4,24}$/.test(p.shopifyVariantId)) {
      throw new Error('Shopify Variant ID must contain 4 to 24 digits.')
    }
  }
}

/** Builds strictly sequential 1-based PayPal Web Payments Standard cart fields. */
export function buildPayPalCartPayload(store: StoreData, items: CartLineItem[]): { actionUrl: string; fields: Record<string, string> } {
  const business = (store.checkoutConfig.paypalBusiness || '').trim()
  if (!business) throw new Error('Configure a PayPal business email or Merchant ID first.')
  const actionUrl = store.checkoutConfig.paypalSandbox
    ? 'https://www.sandbox.paypal.com/cgi-bin/webscr'
    : 'https://www.paypal.com/cgi-bin/webscr'
  const fields: Record<string, string> = {
    cmd: '_cart',
    upload: '1',
    business,
    currency_code: store.currency,
  }
  let idx = 0
  for (const item of items) {
    if (item.quantity <= 0) continue
    idx += 1
    fields[`item_name_${idx}`] = item.product.name
    fields[`amount_${idx}`] = store.currency === 'JPY'
      ? String(Math.round(item.product.priceCents / 100))
      : (item.product.priceCents / 100).toFixed(2)
    fields[`quantity_${idx}`] = String(Math.floor(item.quantity))
    if (item.product.sku) fields[`item_number_${idx}`] = item.product.sku
    if (item.variant) {
      fields[`on0_${idx}`] = 'Option'
      fields[`os0_${idx}`] = item.variant
    }
  }
  if (idx === 0) throw new Error('Cart is empty.')
  return { actionUrl, fields }
}

/** Builds a Shopify Cart Permalink URL (`https://<store>/cart/{variant}:{qty},...`). */
export function buildShopifyCartUrl(shopifyDomain: string, items: CartLineItem[]): string {
  const cleanHost = shopifyDomain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
  validateAllowedHttpsUrl(`https://${cleanHost}`, [], 'Shopify store domain')
  const pairs = items
    .filter(item => item.quantity > 0 && item.product.shopifyVariantId && /^\d{4,24}$/.test(item.product.shopifyVariantId))
    .map(item => `${item.product.shopifyVariantId}:${Math.floor(item.quantity)}`)
  if (!pairs.length) throw new Error('No cart items have a valid Shopify Variant ID configured.')
  return `https://${cleanHost}/cart/${pairs.join(',')}`
}

/** Builds a zero-fee WhatsApp (`wa.me`) or `mailto:` itemized order request URL. */
export function buildOrderRequestUrl(store: StoreData, items: CartLineItem[]): string {
  const active = items.filter(i => i.quantity > 0)
  if (!active.length) throw new Error('Cart is empty.')
  const subtotal = active.reduce((sum, i) => sum + i.product.priceCents * i.quantity, 0)
  const lines = [
    `Order Request — ${store.storeName}`,
    '',
    ...active.map(i => `- ${i.quantity}x ${i.product.name}${i.variant ? ` (${i.variant})` : ''} — ${formatPrice(i.product.priceCents * i.quantity, store.currency)}`),
    '',
    `Subtotal: ${formatPrice(subtotal, store.currency)}`,
  ].join('\n')

  if (store.checkoutConfig.whatsappPhone && /^\d{7,15}$/.test(store.checkoutConfig.whatsappPhone)) {
    return `https://wa.me/${store.checkoutConfig.whatsappPhone}?text=${encodeURIComponent(lines)}`
  }
  if (store.checkoutConfig.orderEmail) {
    return `mailto:${encodeURIComponent(store.checkoutConfig.orderEmail)}?subject=${encodeURIComponent(`New Order — ${store.storeName}`)}&body=${encodeURIComponent(lines)}`
  }
  throw new Error('Configure a WhatsApp phone number or Order Email in Store settings.')
}

/** Renders the live, responsive static HTML product grid embedded on the site. */
export function storeGridHtml(store: StoreData): string {
  const published = store.products.filter(p => p.published)
  const cards = published.map(product => {
    const tagAttr = product.tags.length ? ` data-likha-tags="${escapeHtml(product.tags.map(t => `#${t}`).join(' '))}"` : ''
    const price = formatPrice(product.priceCents, store.currency)
    const compare = product.compareAtCents && product.compareAtCents > product.priceCents
      ? ` <s style="opacity:.6;font-size:.9rem">${escapeHtml(formatPrice(product.compareAtCents, store.currency))}</s>`
      : ''
    const variantSelect = product.variants.length
      ? `<label style="display:grid;gap:4px;font-size:.82rem;margin:8px 0">Option<select data-likha-variant style="padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px">${product.variants.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('')}</select></label>`
      : ''
    const directUrl = product.stripePaymentLink || product.paymongoLink || product.paypalLink || ''
    const directLabel = product.stripePaymentLink ? 'Buy with Stripe' : product.paymongoLink ? 'Pay with PayMongo' : product.paypalLink ? 'Buy with PayPal' : ''
    const buyBtn = directUrl
      ? `<a class="button" href="${escapeHtml(directUrl)}" target="_blank" rel="noopener noreferrer" style="background:var(--color-brand,#0038a8)">${escapeHtml(directLabel)}</a>`
      : ''
    const cartBtn = store.cartEnabled && product.inStock
      ? `<button type="button" class="button" data-likha-add-to-cart data-product-id="${escapeHtml(product.id)}" data-product-name="${escapeHtml(product.name)}" data-product-sku="${escapeHtml(product.sku)}" data-product-price="${product.priceCents}" data-shopify-variant="${escapeHtml(product.shopifyVariantId || '')}" style="border:0;cursor:pointer;background:var(--color-brand,#0038a8)">Add to cart</button>`
      : ''
    const stockBadge = !product.inStock ? '<span style="font-size:.75rem;color:#b91c1c;font-weight:600">Out of stock</span>' : ''
    return `<article id="product-${escapeHtml(product.slug)}" class="card likha-store-card"${tagAttr} style="border-radius:var(--radius-base,8px)">${product.image ? `<img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px;margin-bottom:10px">` : ''}<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h3 style="margin:0">${escapeHtml(product.name)}</h3><strong>${escapeHtml(price)}${compare}</strong></div>${stockBadge}<p style="margin:8px 0;font-size:.9rem;opacity:.85">${escapeHtml(product.description)}</p>${variantSelect}<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${cartBtn}${buyBtn}</div></article>`
  }).join('')

  return `<section class="wrap likha-store-section" data-likha-store-grid data-store-currency="${escapeHtml(store.currency)}" data-checkout-mode="${escapeHtml(store.checkoutMode)}"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px"><div><p class="eyebrow">Storefront</p><h2 style="margin:0">${escapeHtml(store.storeName)}</h2></div>${store.cartEnabled ? '<button type="button" class="button" data-likha-open-cart style="border:0;cursor:pointer">Cart (<span data-likha-cart-count>0</span>)</button>' : ''}</div><div class="grid" style="margin-top:20px">${cards || '<p>No published products yet. Add items in the Store panel.</p>'}</div></section>`
}
