/**
 * @fileoverview Interactive SMB homepage widgets: IP-detected Business ROI
 * calculator, interactive Payment Checkout preview tabs, and live `#hashtag`
 * search mini-demo.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export type RoiCurrency = 'USD' | 'PHP' | 'EUR' | 'GBP' | 'SGD' | 'AUD' | 'CAD' | 'JPY'

interface CurrencyMeta {
  symbol: string
  rate: number
  decimals: number
}

const CURRENCY_META: Record<RoiCurrency, CurrencyMeta> = {
  USD: { symbol: '$', rate: 1, decimals: 0 },
  PHP: { symbol: '₱', rate: 56, decimals: 0 },
  EUR: { symbol: '€', rate: 0.92, decimals: 0 },
  GBP: { symbol: '£', rate: 0.79, decimals: 0 },
  SGD: { symbol: 'S$', rate: 1.34, decimals: 0 },
  AUD: { symbol: 'A$', rate: 1.52, decimals: 0 },
  CAD: { symbol: 'C$', rate: 1.38, decimals: 0 },
  JPY: { symbol: '¥', rate: 150, decimals: 0 },
}

const COUNTRY_TO_CURRENCY: Record<string, RoiCurrency> = {
  PH: 'PHP', US: 'USD', GB: 'GBP', UK: 'GBP', SG: 'SGD', AU: 'AUD', CA: 'CAD', JP: 'JPY',
  DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', IE: 'EUR', PT: 'EUR', FI: 'EUR',
}

/** Maps a Cloudflare ISO-3166 country code to a supported ROI currency, defaulting to `USD`. */
export function currencyFromCountryCode(country: string | undefined | null): RoiCurrency {
  if (!country || typeof country !== 'string') return 'USD'
  return COUNTRY_TO_CURRENCY[country.trim().toUpperCase()] ?? 'USD'
}

export interface RoiCalculation {
  currency: RoiCurrency
  monthlyDisplay: string
  annualSavingsDisplay: string
  threeYearSavingsDisplay: string
  ordersPerYear: number
}

function formatMoney(usdAmount: number, currency: RoiCurrency): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.USD
  const converted = Math.round(usdAmount * meta.rate)
  return `${meta.symbol}${converted.toLocaleString('en-US')}`
}

/** Computes annual & 3-year software savings when switching from a paid builder to Likha Web ($0/mo). */
export function calculateBusinessRoi(
  monthlyBillUsd: number,
  monthlyOrders: number,
  currency: RoiCurrency = 'USD',
): RoiCalculation {
  const safeMonthly = Math.max(0, Math.min(500, Math.round(monthlyBillUsd)))
  const safeOrders = Math.max(0, Math.min(10000, Math.round(monthlyOrders)))
  // Includes typical 2% third-party builder transaction fee avoided on ~$25 average order value.
  const avoidedPlatformCommissionUsd = Math.round(safeOrders * 25 * 0.02 * 12)
  const annualUsd = safeMonthly * 12 + avoidedPlatformCommissionUsd
  return {
    currency,
    monthlyDisplay: formatMoney(safeMonthly, currency),
    annualSavingsDisplay: formatMoney(annualUsd, currency),
    threeYearSavingsDisplay: formatMoney(annualUsd * 3, currency),
    ordersPerYear: safeOrders * 12,
  }
}

/** Wires interactive Story previews and the IP-aware ROI calculator on the homepage. */
export function initHomeSmbWidgets(
  doc: Document = document,
  fetchImpl?: typeof fetch,
): () => void {
  const cleanups: Array<() => void> = []

  // 1. Story Panel 0: Interactive Checkout Method Tabs
  const payTabs = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-pay-tab]'))
  const payPanels = Array.from(doc.querySelectorAll<HTMLElement>('[data-pay-panel]'))
  for (const tab of payTabs) {
    const onClick = () => {
      const target = tab.dataset.payTab || ''
      payTabs.forEach(t => {
        const active = t === tab
        t.classList.toggle('is-active', active)
        t.setAttribute('aria-pressed', active ? 'true' : 'false')
      })
      payPanels.forEach(p => {
        p.hidden = p.dataset.payPanel !== target
      })
    }
    tab.addEventListener('click', onClick)
    cleanups.push(() => tab.removeEventListener('click', onClick))
  }

  // 2. Story Panel 1: Interactive #Hashtag Site Search Mini-Preview
  const tagChips = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-demo-tag]'))
  const searchRows = Array.from(doc.querySelectorAll<HTMLElement>('[data-demo-result]'))
  const searchReadout = doc.querySelector<HTMLElement>('[data-demo-search-query]')
  for (const chip of tagChips) {
    const onClick = () => {
      const tag = chip.dataset.demoTag || 'all'
      tagChips.forEach(c => {
        const active = c === chip
        c.classList.toggle('is-active', active)
        c.setAttribute('aria-pressed', active ? 'true' : 'false')
      })
      if (searchReadout) searchReadout.textContent = tag === 'all' ? 'Search menu, #catering, #book…' : `#${tag}`
      searchRows.forEach(row => {
        const rowTags = (row.dataset.demoResult || '').split(' ')
        row.hidden = tag !== 'all' && !rowTags.includes(tag)
      })
    }
    chip.addEventListener('click', onClick)
    cleanups.push(() => chip.removeEventListener('click', onClick))
  }

  // 3. Interactive Business ROI Calculator (IP-detected currency with USD fallback)
  const billSlider = doc.querySelector<HTMLInputElement>('[data-roi-bill]')
  const ordersSlider = doc.querySelector<HTMLInputElement>('[data-roi-orders]')
  const currencySel = doc.querySelector<HTMLSelectElement>('[data-roi-currency]')
  const billOut = doc.querySelector<HTMLElement>('[data-roi-bill-out]')
  const ordersOut = doc.querySelector<HTMLElement>('[data-roi-orders-out]')
  const annualOut = doc.querySelector<HTMLElement>('[data-roi-annual]')
  const threeYrOut = doc.querySelector<HTMLElement>('[data-roi-3yr]')
  const regionNote = doc.querySelector<HTMLElement>('[data-roi-region-note]')
  const presets = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-roi-preset]'))

  let activeCurrency: RoiCurrency = 'USD'

  const renderRoi = () => {
    const bill = Number(billSlider?.value ?? 49)
    const orders = Number(ordersSlider?.value ?? 40)
    const res = calculateBusinessRoi(bill, orders, activeCurrency)
    if (billOut) billOut.textContent = `${res.monthlyDisplay}/mo`
    if (ordersOut) ordersOut.textContent = `${orders} orders/mo`
    if (annualOut) annualOut.textContent = res.annualSavingsDisplay
    if (threeYrOut) threeYrOut.textContent = res.threeYearSavingsDisplay
  }

  if (billSlider) {
    billSlider.addEventListener('input', renderRoi)
    cleanups.push(() => billSlider.removeEventListener('input', renderRoi))
  }
  if (ordersSlider) {
    ordersSlider.addEventListener('input', renderRoi)
    cleanups.push(() => ordersSlider.removeEventListener('input', renderRoi))
  }
  if (currencySel) {
    const onCurrChange = () => {
      activeCurrency = (currencySel.value as RoiCurrency) || 'USD'
      renderRoi()
    }
    currencySel.addEventListener('change', onCurrChange)
    cleanups.push(() => currencySel.removeEventListener('change', onCurrChange))
  }
  for (const btn of presets) {
    const onPreset = () => {
      presets.forEach(p => {
        const active = p === btn
        p.classList.toggle('is-active', active)
        p.setAttribute('aria-pressed', active ? 'true' : 'false')
      })
      if (billSlider && btn.dataset.roiBillVal) billSlider.value = btn.dataset.roiBillVal
      if (ordersSlider && btn.dataset.roiOrdersVal) ordersSlider.value = btn.dataset.roiOrdersVal
      renderRoi()
    }
    btn.addEventListener('click', onPreset)
    cleanups.push(() => btn.removeEventListener('click', onPreset))
  }

  if (billSlider || annualOut) {
    renderRoi()
    const fetcher = fetchImpl ?? (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined)
    if (fetcher) {
      void fetcher('/api/region', { credentials: 'same-origin' })
        .then(r => (r.ok ? r.json() as Promise<{ country?: string }> : null))
        .then(data => {
          const detected = currencyFromCountryCode(data?.country)
          activeCurrency = detected
          if (currencySel) currencySel.value = detected
          if (regionNote && data?.country) {
            regionNote.textContent = `Auto-detected ${detected} (${data.country}) · Switch currency anytime`
          }
          renderRoi()
        })
        .catch(() => {
          activeCurrency = 'USD'
          if (currencySel) currencySel.value = 'USD'
          renderRoi()
        })
    }
  }

  return () => cleanups.forEach(fn => fn())
}
