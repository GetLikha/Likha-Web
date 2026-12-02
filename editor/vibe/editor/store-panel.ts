/**
 * @fileoverview In-editor Storefront & Product/Menu Manager panel.
 *
 * Lets site owners manage products, load one-click Cafe/Menu or Retail presets,
 * configure auto-detected currency and zero-backend checkout modes (Stripe,
 * PayMongo, PayPal cart upload, Shopify Cart Permalink, WhatsApp/Email Order
 * Request), and insert live Product Grids onto the canvas.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { LocalStore } from '../store'
import {
  createCafeMenuPreset,
  createRetailStorePreset,
  formatPrice,
  StoreCheckoutMode,
  StoreCurrency,
  StoreProduct,
  SUPPORTED_CURRENCIES,
} from '../shared/store-data'
import { parseHashtags } from '../shared/search-index'
import { $, element } from '../shared/dom'
import type { DialogUi } from './dialog-helpers'

export interface StorePanelContext {
  ui: DialogUi
  getStore: () => LocalStore | undefined
  insert: (content: string) => void
  changed: () => void
  container?: HTMLElement
}

function slugify(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 44) || 'product'
}

/** Renders the interactive Store / Products panel inside the provided container (or `#store-panel`). */
export function renderStorePanel(ctx: StorePanelContext): void {
  const host = ctx.container ?? document.getElementById('store-panel')
  const store = ctx.getStore()
  if (!host || !store) return

  const data = store.get()
  host.replaceChildren()

  const applyAndRefresh = (next: ReturnType<LocalStore['get']>, message: string) => {
    try {
      store.apply(next)
      ctx.changed()
      renderStorePanel(ctx)
      ctx.ui.notify(message)
    } catch (err) {
      ctx.ui.notify(err instanceof Error ? err.message : 'Unable to update store.', true)
    }
  }

  // 1. Quick Presets & Insert Grid actions
  const quickRow = element('div', undefined, 'store-panel-actions')
  const insertBtn = element('button', 'Insert Product Grid', 'primary')
  insertBtn.type = 'button'
  insertBtn.onclick = () => {
    ctx.insert(store.renderGridHtml())
    ctx.ui.notify('Inserted live Product Grid onto the page.')
  }
  const cafeBtn = element('button', 'Cafe / Menu preset')
  cafeBtn.type = 'button'
  cafeBtn.onclick = () => applyAndRefresh(createCafeMenuPreset(data.currency), 'Loaded Cafe / Menu preset.')
  const retailBtn = element('button', 'Retail preset')
  retailBtn.type = 'button'
  retailBtn.onclick = () => applyAndRefresh(createRetailStorePreset(data.currency), 'Loaded Retail Store preset.')
  quickRow.append(insertBtn, cafeBtn, retailBtn)
  host.append(quickRow)

  // 2. Store & Checkout Settings Form
  const settings = element('form', undefined, 'store-settings-form')
  const nameIn = element('input'); nameIn.type = 'text'; nameIn.value = data.storeName; nameIn.maxLength = 80
  const currSel = element('select')
  for (const c of SUPPORTED_CURRENCIES) {
    const o = element('option', c); o.value = c; currSel.append(o)
  }
  currSel.value = data.currency

  const modeSel = element('select')
  for (const [val, label] of [
    ['payment-links', 'Direct Payment Links (Stripe / PayMongo / PayPal)'],
    ['paypal-cart', 'PayPal Multi-Item Cart Upload ($0)'],
    ['shopify-cart', 'Shopify Cart Permalink Add-on'],
    ['order-request', 'WhatsApp / Email Order Request ($0 fee)'],
  ] as const) {
    const o = element('option', label); o.value = val; modeSel.append(o)
  }
  modeSel.value = data.checkoutMode

  const cartCheck = element('input'); cartCheck.type = 'checkbox'; cartCheck.checked = data.cartEnabled
  const paypalIn = element('input'); paypalIn.type = 'text'; paypalIn.placeholder = 'merchant@example.com'; paypalIn.value = data.checkoutConfig.paypalBusiness || ''
  const shopifyIn = element('input'); shopifyIn.type = 'text'; shopifyIn.placeholder = 'your-shop.myshopify.com'; shopifyIn.value = data.checkoutConfig.shopifyDomain || ''
  const whatsappIn = element('input'); whatsappIn.type = 'text'; whatsappIn.placeholder = '639171234567 (digits only)'; whatsappIn.value = data.checkoutConfig.whatsappPhone || ''
  const emailIn = element('input'); emailIn.type = 'email'; emailIn.placeholder = 'orders@example.com'; emailIn.value = data.checkoutConfig.orderEmail || ''

  const field = (label: string, input: HTMLElement) => {
    const l = element('label', label); l.append(input); return l
  }
  const cartLabel = element('label', undefined, 'store-check-label')
  cartLabel.append(cartCheck, element('span', 'Enable shopping cart drawer'))

  const saveSettingsBtn = element('button', 'Save store settings')
  saveSettingsBtn.type = 'submit'
  settings.onsubmit = ev => {
    ev.preventDefault()
    const next = store.get()
    next.storeName = nameIn.value.trim() || 'My Store'
    next.currency = currSel.value as StoreCurrency
    next.checkoutMode = modeSel.value as StoreCheckoutMode
    next.cartEnabled = cartCheck.checked
    next.checkoutConfig = {
      paypalBusiness: paypalIn.value.trim() || undefined,
      shopifyDomain: shopifyIn.value.trim() || undefined,
      whatsappPhone: whatsappIn.value.trim() || undefined,
      orderEmail: emailIn.value.trim() || undefined,
    }
    applyAndRefresh(next, 'Store settings saved and synced.')
  }

  settings.append(
    field('Store name', nameIn),
    field('Currency (auto-detected by region)', currSel),
    field('Checkout mode', modeSel),
    cartLabel,
    field('PayPal business email / ID', paypalIn),
    field('Shopify store domain', shopifyIn),
    field('WhatsApp order phone (digits)', whatsappIn),
    field('Order request email', emailIn),
    saveSettingsBtn,
  )
  host.append(settings)

  // 3. Products List + Add/Edit
  const header = element('div', undefined, 'store-products-head')
  header.append(element('strong', `Products (${data.products.length})`))
  const addBtn = element('button', '+ Add product', 'primary')
  addBtn.type = 'button'
  addBtn.onclick = () => openProductForm(ctx, undefined)
  header.append(addBtn)
  host.append(header)

  const list = element('div', undefined, 'store-products-list')
  if (!data.products.length) {
    list.append(element('p', 'No products yet. Add a product or load a preset above.', 'store-empty'))
  }
  for (const product of data.products) {
    const row = element('div', undefined, 'store-product-row')
    const meta = element('div')
    meta.append(
      element('strong', product.name),
      element('small', `${formatPrice(product.priceCents, data.currency)}${product.tags.length ? ` · ${product.tags.map(t => `#${t}`).join(' ')}` : ''}`),
    )
    const btns = element('div', undefined, 'store-product-btns')
    const editBtn = element('button', 'Edit'); editBtn.type = 'button'
    editBtn.onclick = () => openProductForm(ctx, product)
    const delBtn = element('button', 'Delete'); delBtn.type = 'button'
    delBtn.onclick = () => {
      const next = store.get()
      next.products = next.products.filter(p => p.id !== product.id)
      applyAndRefresh(next, `Deleted “${product.name}”.`)
    }
    btns.append(editBtn, delBtn)
    row.append(meta, btns)
    list.append(row)
  }
  host.append(list)
}

function openProductForm(ctx: StorePanelContext, existing?: StoreProduct): void {
  const store = ctx.getStore()
  if (!store) return
  const dialog = $<HTMLDialogElement>('dialog')
  const title = $('dialog-title')
  const body = $('dialog-body')
  title.textContent = existing ? `Edit “${existing.name}”` : 'Add Product / Menu Item'

  const form = element('form', undefined, 'store-product-form')
  const nameIn = element('input'); nameIn.required = true; nameIn.value = existing?.name ?? ''
  const priceIn = element('input'); priceIn.type = 'number'; priceIn.step = '0.01'; priceIn.min = '0'; priceIn.required = true
  priceIn.value = existing ? (existing.priceCents / 100).toFixed(2) : '9.99'
  const catIn = element('input'); catIn.value = existing?.category ?? 'General'
  const skuIn = element('input'); skuIn.value = existing?.sku ?? ''
  const tagsIn = element('input'); tagsIn.placeholder = '#coffee #bestseller'; tagsIn.value = existing?.tags.map(t => `#${t}`).join(' ') ?? ''
  const variantsIn = element('input'); variantsIn.placeholder = 'Regular, Large'; variantsIn.value = existing?.variants.join(', ') ?? ''
  const descIn = element('textarea'); descIn.rows = 3; descIn.value = existing?.description ?? ''
  const stripeIn = element('input'); stripeIn.type = 'url'; stripeIn.placeholder = 'https://buy.stripe.com/...'; stripeIn.value = existing?.stripePaymentLink ?? ''
  const paymongoIn = element('input'); paymongoIn.type = 'url'; paymongoIn.placeholder = 'https://pm.link/...'; paymongoIn.value = existing?.paymongoLink ?? ''
  const paypalIn = element('input'); paypalIn.type = 'url'; paypalIn.placeholder = 'https://paypal.me/...'; paypalIn.value = existing?.paypalLink ?? ''
  const shopifyIn = element('input'); shopifyIn.placeholder = 'Shopify numeric Variant ID'; shopifyIn.value = existing?.shopifyVariantId ?? ''
  const stockCheck = element('input'); stockCheck.type = 'checkbox'; stockCheck.checked = existing?.inStock ?? true
  const pubCheck = element('input'); pubCheck.type = 'checkbox'; pubCheck.checked = existing?.published ?? true

  const field = (label: string, el: HTMLElement) => { const l = element('label', label); l.append(el); return l }
  const stockLbl = element('label', undefined, 'store-check-label'); stockLbl.append(stockCheck, element('span', 'In stock'))
  const pubLbl = element('label', undefined, 'store-check-label'); pubLbl.append(pubCheck, element('span', 'Published'))

  const actions = element('div', undefined, 'dialog-actions')
  const cancelBtn = element('button', 'Cancel'); cancelBtn.type = 'button'; cancelBtn.onclick = () => dialog.close()
  const saveBtn = element('button', existing ? 'Save product' : 'Add product', 'primary'); saveBtn.type = 'submit'
  actions.append(cancelBtn, saveBtn)

  form.onsubmit = ev => {
    ev.preventDefault()
    const next = store.get()
    const name = nameIn.value.trim()
    const baseSlug = slugify(name)
    let slug = existing?.slug || baseSlug
    if (!existing && next.products.some(p => p.slug === slug)) {
      slug = `${baseSlug.slice(0, 38)}-${Math.random().toString(36).slice(2, 6)}`
    }
    const item: StoreProduct = {
      id: existing?.id || `prod-${Math.random().toString(36).slice(2, 10)}`,
      slug,
      name,
      sku: skuIn.value.trim(),
      category: catIn.value.trim() || 'General',
      priceCents: Math.max(0, Math.round((parseFloat(priceIn.value) || 0) * 100)),
      description: descIn.value.trim(),
      image: existing?.image ?? '',
      tags: parseHashtags(tagsIn.value, false),
      variants: variantsIn.value.split(',').map(v => v.trim()).filter(Boolean).slice(0, 12),
      inStock: stockCheck.checked,
      published: pubCheck.checked,
      stripePaymentLink: stripeIn.value.trim() || undefined,
      paymongoLink: paymongoIn.value.trim() || undefined,
      paypalLink: paypalIn.value.trim() || undefined,
      shopifyVariantId: shopifyIn.value.trim() || undefined,
    }
    if (existing) next.products = next.products.map(p => (p.id === existing.id ? item : p))
    else next.products.push(item)
    try {
      store.apply(next)
      ctx.changed()
      renderStorePanel(ctx)
      dialog.close()
      ctx.ui.notify(existing ? `Updated “${item.name}”.` : `Added “${item.name}”.`)
    } catch (err) {
      ctx.ui.notify(err instanceof Error ? err.message : 'Invalid product fields.', true)
    }
  }

  form.append(
    field('Product name', nameIn),
    field('Price', priceIn),
    field('Category', catIn),
    field('SKU (optional)', skuIn),
    field('Search #hashtags', tagsIn),
    field('Variants (comma-separated)', variantsIn),
    field('Description', descIn),
    field('Stripe Payment Link (optional)', stripeIn),
    field('PayMongo Link (optional)', paymongoIn),
    field('PayPal Link (optional)', paypalIn),
    field('Shopify Variant ID (optional)', shopifyIn),
    stockLbl,
    pubLbl,
    actions,
  )
  body.replaceChildren(form)
  dialog.showModal()
}
