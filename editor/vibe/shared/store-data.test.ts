/**
 * @fileoverview Unit tests for the Zero-Backend Storefront catalog schema,
 * region-aware default currency detection, payment link validation, and
 * PayPal / Shopify / WhatsApp checkout builders (`editor/vibe/shared/store-data.ts`).
 */
import {
  buildOrderRequestUrl,
  buildPayPalCartPayload,
  buildShopifyCartUrl,
  createCafeMenuPreset,
  createRetailStorePreset,
  detectDefaultCurrency,
  formatPrice,
  storeGridHtml,
  validateStore,
} from './store-data'
import { buildStoreRuntimeJs } from '../store-runtime'

describe('Zero-Backend Storefront & Payment Links', () => {
  test('detectDefaultCurrency selects region currency and defaults to USD on unmapped/error', () => {
    expect(detectDefaultCurrency({ timeZone: 'Asia/Manila' })).toBe('PHP')
    expect(detectDefaultCurrency({ timeZone: 'Europe/London' })).toBe('GBP')
    expect(detectDefaultCurrency({ timeZone: 'Asia/Tokyo' })).toBe('JPY')
    expect(detectDefaultCurrency({ timeZone: 'Europe/Berlin' })).toBe('EUR')
    expect(detectDefaultCurrency({ locale: 'en-SG', timeZone: 'Etc/UTC' })).toBe('SGD')
    expect(detectDefaultCurrency({ locale: 'xx-ZZ', timeZone: 'Etc/UTC', languages: [] })).toBe('USD')
  })

  test('presets pass strict store validation and format prices cleanly', () => {
    const cafe = createCafeMenuPreset('PHP')
    const retail = createRetailStorePreset('USD')
    expect(() => validateStore(cafe)).not.toThrow()
    expect(() => validateStore(retail)).not.toThrow()
    expect(formatPrice(1995, 'USD')).toBe('$19.95')
    expect(formatPrice(18000, 'PHP')).toBe('₱180.00')
    expect(formatPrice(150000, 'JPY')).toBe('¥1,500')
  })

  test('validateStore enforces strict HTTPS host allowlists for Stripe, PayMongo, and PayPal links', () => {
    const valid = createRetailStorePreset('USD')
    valid.products[0].stripePaymentLink = 'https://buy.stripe.com/test_123'
    valid.products[0].paymongoLink = 'https://pm.link/likha/test'
    valid.products[0].paypalLink = 'https://paypal.me/likhastudio/24'
    valid.products[0].shopifyVariantId = '441234567890'
    expect(() => validateStore(valid)).not.toThrow()

    const badStripe = createRetailStorePreset('USD')
    badStripe.products[0].stripePaymentLink = 'https://evil.example/steal'
    expect(() => validateStore(badStripe)).toThrow(/Stripe Payment Link/i)

    const badPayMongo = createRetailStorePreset('USD')
    badPayMongo.products[0].paymongoLink = 'javascript:alert(1)'
    expect(() => validateStore(badPayMongo)).toThrow(/PayMongo Link/i)
  })

  test('checkout builders produce valid PayPal, Shopify, and WhatsApp/Email handoffs', () => {
    const store = createCafeMenuPreset('PHP')
    store.checkoutConfig.paypalBusiness = 'cafe@example.com'
    store.checkoutConfig.whatsappPhone = '639171234567'
    store.products[0].shopifyVariantId = '1122334455'
    store.products[1].shopifyVariantId = '9988776655'

    const items = [
      { product: store.products[0], variant: '16oz Large', quantity: 2 },
      { product: store.products[1], variant: 'Iced', quantity: 1 },
    ]

    const pp = buildPayPalCartPayload(store, items)
    expect(pp.actionUrl).toBe('https://www.paypal.com/cgi-bin/webscr')
    expect(pp.fields.cmd).toBe('_cart')
    expect(pp.fields.upload).toBe('1')
    expect(pp.fields.item_name_1).toBe('Iced Spanish Latte')
    expect(pp.fields.quantity_1).toBe('2')
    expect(pp.fields.os0_1).toBe('16oz Large')
    expect(pp.fields.item_name_2).toBe('Ceremonial Matcha Latte')

    expect(buildShopifyCartUrl('likha-cafe.myshopify.com', items))
      .toBe('https://likha-cafe.myshopify.com/cart/1122334455:2,9988776655:1')

    const wa = buildOrderRequestUrl(store, items)
    expect(wa).toContain('https://wa.me/639171234567?text=')
    expect(decodeURIComponent(wa)).toContain('2x Iced Spanish Latte (16oz Large)')

    const html = storeGridHtml(store)
    expect(html).toContain('data-likha-store-grid')
    expect(html).toContain('id="product-iced-spanish-latte"')

    const runtime = buildStoreRuntimeJs(store)
    expect(runtime).not.toMatch(/\b(?:eval|Function|innerHTML|outerHTML|document\.write|document\.cookie|fetch)\b/)
  })
})
