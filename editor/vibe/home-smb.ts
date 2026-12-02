/**
 * @fileoverview Interactive SMB homepage widgets:
 * - "Made with Likha Web" Design Showcase Carousel (touch scroll-snap, industry pills, arrows)
 * - Story Panel 0 Interactive Mini-Storefront (live clickable "+ Add" shopping bag)
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export interface MiniBagState {
  count: number
  totalUsd: number
}

/** Pure helper updating the demo shopping bag count and USD subtotal. */
export function addDemoBagItem(state: MiniBagState, priceUsd: number): MiniBagState {
  const safePrice = Math.max(0, Math.round(priceUsd))
  return {
    count: state.count + 1,
    totalUsd: state.totalUsd + safePrice,
  }
}

/** Wires the Design Showcase Carousel and interactive Mini-Storefront on the homepage. */
export function initHomeSmbWidgets(doc: Document = document): () => void {
  const cleanups: Array<() => void> = []

  // 1. "Made with Likha Web" Design Showcase Carousel
  const track = doc.querySelector<HTMLElement>('[data-carousel-track]')
  const slides = Array.from(doc.querySelectorAll<HTMLElement>('[data-carousel-slide]'))
  const jumpBtns = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-carousel-jump]'))
  const prevBtn = doc.querySelector<HTMLButtonElement>('[data-carousel-prev]')
  const nextBtn = doc.querySelector<HTMLButtonElement>('[data-carousel-next]')
  let activeSlide = 0

  const setCarouselIndex = (index: number) => {
    if (!slides.length) return
    activeSlide = ((index % slides.length) + slides.length) % slides.length
    jumpBtns.forEach((btn, idx) => {
      const active = idx === activeSlide
      btn.classList.toggle('is-active', active)
      btn.setAttribute('aria-pressed', active ? 'true' : 'false')
    })
    const target = slides[activeSlide]
    if (track && target && typeof track.scrollTo === 'function') {
      track.scrollTo({ left: target.offsetLeft, behavior: 'smooth' })
    }
  }

  for (const btn of jumpBtns) {
    const idx = Number(btn.dataset.carouselJump ?? 0)
    const onJump = () => setCarouselIndex(idx)
    btn.addEventListener('click', onJump)
    cleanups.push(() => btn.removeEventListener('click', onJump))
  }
  if (prevBtn) {
    const onPrev = () => setCarouselIndex(activeSlide - 1)
    prevBtn.addEventListener('click', onPrev)
    cleanups.push(() => prevBtn.removeEventListener('click', onPrev))
  }
  if (nextBtn) {
    const onNext = () => setCarouselIndex(activeSlide + 1)
    nextBtn.addEventListener('click', onNext)
    cleanups.push(() => nextBtn.removeEventListener('click', onNext))
  }

  // 2. Story Panel 0: Interactive Mini-Storefront Shopping Bag
  let bag: MiniBagState = { count: 1, totalUsd: 28 }
  const countEl = doc.querySelector<HTMLElement>('[data-demo-bag-count]')
  const totalEl = doc.querySelector<HTMLElement>('[data-demo-bag-total]')
  const bagPill = doc.querySelector<HTMLElement>('[data-demo-bag]')
  const toastEl = doc.querySelector<HTMLElement>('[data-demo-store-toast]')
  const addBtns = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-demo-add]'))

  for (const btn of addBtns) {
    const onAdd = () => {
      const price = Number(btn.dataset.demoAdd ?? 0)
      const name = btn.dataset.demoName || 'Item'
      bag = addDemoBagItem(bag, price)
      if (countEl) countEl.textContent = String(bag.count)
      if (totalEl) totalEl.textContent = String(bag.totalUsd)
      if (toastEl) toastEl.textContent = `Added ${name} — ${bag.count} item${bag.count === 1 ? '' : 's'} ($${bag.totalUsd}) ready for checkout ✓`
      if (bagPill) {
        bagPill.classList.remove('is-bump')
        void bagPill.offsetWidth
        bagPill.classList.add('is-bump')
      }
    }
    btn.addEventListener('click', onAdd)
    cleanups.push(() => btn.removeEventListener('click', onAdd))
  }

  return () => cleanups.forEach(fn => fn())
}
