// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
// First-time guided interactive tutorial for the site editor.
// Keep EDITOR_TOUR_STEPS updated (<= 10 steps) whenever new core features ship.

export const TOUR_STORAGE_KEY = 'likha-editor-tour-v1'
export const MAX_TOUR_STEPS = 10

export type TourStatus = 'pending' | 'completed' | 'skipped'

export interface TourStep {
  id: string
  selector: string
  title: string
  body: string
  illustration: 'modes' | 'elements' | 'canvas' | 'toolbar' | 'brand' | 'viewport' | 'search' | 'export'
}

export const EDITOR_TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome-mode',
    selector: '.mode-control',
    title: 'Welcome to Simple Mode',
    body: 'Simple mode gives you a clean, focused visual studio by default. Switch to Guided or Advanced anytime — your site and styles stay 100% synced.',
    illustration: 'modes',
  },
  {
    id: 'elements-embeds',
    selector: '#left-panel',
    title: 'Add Elements, Forms & Embeds',
    body: 'Drag or tap blocks to build your page, or embed Google Maps, Google Forms, Calendly bookings, YouTube videos, and clean custom HTML.',
    illustration: 'elements',
  },
  {
    id: 'live-canvas',
    selector: '#canvas',
    title: 'Edit Directly on Your Canvas',
    body: 'Click any element to select it, or double-click any heading or paragraph to edit text right on the page.',
    illustration: 'canvas',
  },
  {
    id: 'quick-toolbar',
    selector: '#simple-toolbar',
    title: 'Style & Animate in One Click',
    body: 'Use the quick formatting bar to change fonts, sizes, brand colors, corners, spacing, and interactive motion like 3D Tilt or Scroll Reveal.',
    illustration: 'toolbar',
  },
  {
    id: 'pages-brand',
    selector: '.tool-rail',
    title: 'Pages, Uploads & Brand Kit',
    body: 'Use the left rail to add pages (including a custom 404), upload images, manage reusable sections, and customize global Brand colors or CSS plugins.',
    illustration: 'brand',
  },
  {
    id: 'responsive-viewports',
    selector: '#device',
    title: 'Preview Every Screen Size',
    body: 'Switch smoothly between Desktop, Tablet, Mobile, or your own custom breakpoints to make sure your site looks great everywhere.',
    illustration: 'viewport',
  },
  {
    id: 'search-undo',
    selector: '#command-search',
    title: 'Jump Anywhere with Search & Undo',
    body: 'Press Ctrl+K (or Cmd+K) to jump straight to any page, tool, or setting. Undo and Redo are always one click away.',
    illustration: 'search',
  },
  {
    id: 'preview-export',
    selector: '#export',
    title: 'Preview & Export Anytime',
    body: 'Click Preview to test animations and embeds live, or Export site to download a fast, secure, self-contained website ZIP you own completely.',
    illustration: 'export',
  },
]

export function readTourStatus(storage?: Pick<Storage, 'getItem'>): TourStatus {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    const raw = store?.getItem(TOUR_STORAGE_KEY)
    if (raw === 'completed' || raw === 'skipped') return raw
    return 'pending'
  } catch {
    return 'completed'
  }
}

export function saveTourStatus(status: 'completed' | 'skipped', storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    store?.setItem(TOUR_STORAGE_KEY, status)
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export function shouldAutoStartTour(storage?: Pick<Storage, 'getItem'>): boolean {
  return readTourStatus(storage) === 'pending'
}

function buildIllustrationSvg(kind: TourStep['illustration']): string {
  switch (kind) {
  case 'modes':
    return '<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="10" fill="#eef3ff"/><rect x="14" y="14" width="252" height="22" rx="6" fill="#0038a8"/><circle cx="28" cy="25" r="4" fill="#fbd116"/><rect x="40" y="21" width="54" height="8" rx="4" fill="#fff" opacity=".85"/><rect x="196" y="19" width="60" height="12" rx="6" fill="#fff"/><rect x="14" y="44" width="76" height="38" rx="6" fill="#18191b"/><rect x="98" y="44" width="168" height="38" rx="6" fill="#fff" stroke="#d8e1e6"/><rect x="112" y="54" width="88" height="8" rx="4" fill="#0038a8" opacity=".25"/><rect x="112" y="67" width="124" height="6" rx="3" fill="#94a3b8" opacity=".45"/></svg>'
  case 'elements':
    return '<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="10" fill="#f1f5f9"/><rect x="18" y="14" width="70" height="30" rx="7" fill="#fff" stroke="#cbd5e1"/><rect x="96" y="14" width="70" height="30" rx="7" fill="#fff" stroke="#0038a8" stroke-width="1.5"/><rect x="174" y="14" width="88" height="30" rx="7" fill="#e0ebff"/><rect x="18" y="52" width="116" height="30" rx="7" fill="#fff" stroke="#cbd5e1"/><rect x="142" y="52" width="120" height="30" rx="7" fill="#fff" stroke="#cbd5e1"/><circle cx="114" cy="29" r="5" fill="#ce1126"/><rect x="124" y="26" width="32" height="6" rx="3" fill="#0a1113" opacity=".6"/><rect x="186" y="25" width="64" height="8" rx="4" fill="#0038a8"/></svg>'
  case 'canvas':
    return '<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="10" fill="#e8edf2"/><rect x="28" y="12" width="224" height="72" rx="8" fill="#fff" stroke="#cbd5e1"/><rect x="44" y="24" width="120" height="14" rx="4" fill="#0a1113" opacity=".82"/><rect x="42" y="21" width="124" height="20" rx="4" fill="none" stroke="#0038a8" stroke-width="1.5" stroke-dasharray="4 3"/><rect x="44" y="48" width="180" height="7" rx="3.5" fill="#94a3b8" opacity=".55"/><rect x="44" y="61" width="72" height="14" rx="7" fill="#0038a8"/></svg>'
  case 'toolbar':
    return '<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="10" fill="#eef3ff"/><rect x="14" y="28" width="252" height="40" rx="10" fill="#fff" stroke="#cbd5e1"/><rect x="24" y="38" width="54" height="20" rx="6" fill="#eef2f6"/><rect x="86" y="38" width="44" height="20" rx="6" fill="#eef2f6"/><circle cx="148" cy="48" r="8" fill="#0038a8"/><circle cx="168" cy="48" r="8" fill="#ce1126"/><circle cx="188" cy="48" r="8" fill="#fbd116"/><rect x="206" y="38" width="50" height="20" rx="10" fill="#0038a8"/></svg>'
  case 'brand':
    return '<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="10" fill="#f8fafc"/><rect x="14" y="12" width="38" height="72" rx="8" fill="#18191b"/><rect x="22" y="22" width="22" height="14" rx="4" fill="#2a2d33"/><rect x="22" y="42" width="22" height="10" rx="3" fill="#475569"/><rect x="22" y="58" width="22" height="10" rx="3" fill="#475569"/><rect x="64" y="14" width="96" height="68" rx="8" fill="#fff" stroke="#d8e1e6"/><circle cx="84" cy="36" r="10" fill="#0038a8"/><circle cx="110" cy="36" r="10" fill="#ce1126"/><circle cx="136" cy="36" r="10" fill="#fbd116"/><rect x="74" y="58" width="76" height="8" rx="4" fill="#e2e8f0"/><rect x="170" y="14" width="96" height="68" rx="8" fill="#fff" stroke="#d8e1e6"/><rect x="182" y="26" width="72" height="12" rx="4" fill="#eef2f6"/><rect x="182" y="44" width="72" height="12" rx="4" fill="#eef2f6"/><rect x="182" y="62" width="48" height="10" rx="4" fill="#0038a8" opacity=".2"/></svg>'
  case 'viewport':
    return '<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="10" fill="#eef3ff"/><rect x="18" y="16" width="128" height="64" rx="7" fill="#fff" stroke="#0038a8" stroke-width="1.5"/><rect x="158" y="22" width="58" height="58" rx="7" fill="#fff" stroke="#94a3b8"/><rect x="226" y="28" width="36" height="52" rx="7" fill="#fff" stroke="#94a3b8"/><rect x="30" y="28" width="60" height="8" rx="4" fill="#0038a8" opacity=".25"/><rect x="30" y="42" width="102" height="26" rx="4" fill="#f1f5f9"/></svg>'
  case 'search':
    return '<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="10" fill="#f1f5f9"/><rect x="38" y="16" width="204" height="64" rx="10" fill="#fff" stroke="#cbd5e1"/><rect x="52" y="26" width="176" height="16" rx="6" fill="#eef2f6"/><rect x="52" y="48" width="120" height="8" rx="4" fill="#0038a8" opacity=".3"/><rect x="52" y="62" width="150" height="8" rx="4" fill="#cbd5e1"/></svg>'
  case 'export':
    return '<svg viewBox="0 0 280 96" aria-hidden="true"><rect width="280" height="96" rx="10" fill="#ecfdf5"/><rect x="36" y="18" width="208" height="60" rx="12" fill="#fff" stroke="#a7f3d0"/><rect x="54" y="34" width="96" height="28" rx="14" fill="#0038a8"/><rect x="160" y="34" width="68" height="28" rx="14" fill="#eef2f6"/><rect x="74" y="45" width="56" height="6" rx="3" fill="#fff"/><rect x="176" y="45" width="36" height="6" rx="3" fill="#0a1113" opacity=".5"/></svg>'
  }
}

export interface OnboardingTourOptions {
  steps?: TourStep[]
  storage?: Pick<Storage, 'getItem' | 'setItem'>
  onFinish?: (status: 'completed' | 'skipped') => void
}

export interface OnboardingTourController {
  start: (startIndex?: number) => void
  stop: () => void
  next: () => void
  prev: () => void
  isOpen: () => boolean
  currentStep: () => number
}

export function createOnboardingTour(options: OnboardingTourOptions = {}): OnboardingTourController {
  const steps = (options.steps ?? EDITOR_TOUR_STEPS).slice(0, MAX_TOUR_STEPS)
  let index = 0
  let open = false
  let confirmingSkip = false
  let overlay: HTMLDivElement | null = null
  let spotlight: HTMLDivElement | null = null
  let cursor: HTMLDivElement | null = null
  let card: HTMLDivElement | null = null

  const positionElements = () => {
    if (!open || !spotlight || !cursor || !card) return
    const step = steps[index]
    const target = document.querySelector<HTMLElement>(step.selector)
    const vw = window.innerWidth || 1280
    const vh = window.innerHeight || 800

    let rect = { left: vw / 2 - 140, top: vh / 2 - 80, width: 280, height: 160 }
    if (target) {
      const r = target.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) {
        const pad = 6
        rect = {
          left: Math.max(4, r.left - pad),
          top: Math.max(4, r.top - pad),
          width: Math.min(vw - 8, r.width + pad * 2),
          height: Math.min(vh - 8, r.height + pad * 2),
        }
      }
    }

    spotlight.style.left = `${rect.left}px`
    spotlight.style.top = `${rect.top}px`
    spotlight.style.width = `${rect.width}px`
    spotlight.style.height = `${rect.height}px`

    const cursorX = Math.min(vw - 32, Math.max(12, rect.left + Math.min(rect.width * 0.72, rect.width - 14)))
    const cursorY = Math.min(vh - 32, Math.max(12, rect.top + Math.min(rect.height * 0.55, rect.height - 14)))
    cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0)`

    const cardWidth = Math.min(348, vw - 24)
    const cardHeight = card.offsetHeight || 310
    let cardLeft = rect.left + rect.width + 18
    let cardTop = rect.top

    if (cardLeft + cardWidth > vw - 12) {
      cardLeft = rect.left - cardWidth - 18
    }
    if (cardLeft < 12) {
      cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, rect.left + (rect.width - cardWidth) / 2))
      cardTop = rect.top + rect.height + 16
      if (cardTop + cardHeight > vh - 12) {
        cardTop = Math.max(12, rect.top - cardHeight - 16)
      }
    }
    cardTop = Math.max(12, Math.min(vh - cardHeight - 12, cardTop))
    card.style.transform = `translate3d(${Math.round(cardLeft)}px, ${Math.round(cardTop)}px, 0)`
  }

  const finish = (status: 'completed' | 'skipped') => {
    saveTourStatus(status, options.storage)
    stop()
    options.onFinish?.(status)
  }

  const renderCard = () => {
    if (!card) return
    const step = steps[index]
    const isFirst = index === 0
    const isLast = index === steps.length - 1

    card.replaceChildren()

    const media = document.createElement('div')
    media.className = 'likha-tour-media'
    media.innerHTML = buildIllustrationSvg(step.illustration)

    const meta = document.createElement('div')
    meta.className = 'likha-tour-meta'
    const counter = document.createElement('span')
    counter.className = 'likha-tour-counter'
    counter.textContent = `Step ${index + 1} of ${steps.length}`

    const dots = document.createElement('div')
    dots.className = 'likha-tour-dots'
    dots.setAttribute('aria-hidden', 'true')
    steps.forEach((_, i) => {
      const dot = document.createElement('span')
      dot.className = i === index ? 'likha-tour-dot active' : 'likha-tour-dot'
      dots.append(dot)
    })
    meta.append(counter, dots)

    const heading = document.createElement('h3')
    heading.className = 'likha-tour-title'
    heading.textContent = step.title

    const desc = document.createElement('p')
    desc.className = 'likha-tour-body'
    desc.textContent = step.body

    card.append(media, meta, heading, desc)

    if (confirmingSkip) {
      const confirmBox = document.createElement('div')
      confirmBox.className = 'likha-tour-confirm'
      confirmBox.setAttribute('role', 'alertdialog')
      const prompt = document.createElement('p')
      prompt.textContent = 'Are you sure you want to skip the tutorial? You can replay it anytime from Website options.'
      const row = document.createElement('div')
      row.className = 'likha-tour-confirm-actions'
      const keepBtn = document.createElement('button')
      keepBtn.type = 'button'
      keepBtn.textContent = 'Continue tour'
      keepBtn.onclick = () => { confirmingSkip = false; renderCard(); positionElements() }
      const yesSkip = document.createElement('button')
      yesSkip.type = 'button'
      yesSkip.className = 'likha-tour-skip-confirm'
      yesSkip.textContent = 'Yes, skip'
      yesSkip.onclick = () => finish('skipped')
      row.append(keepBtn, yesSkip)
      confirmBox.append(prompt, row)
      card.append(confirmBox)
    } else {
      const footer = document.createElement('div')
      footer.className = 'likha-tour-actions'

      const skipBtn = document.createElement('button')
      skipBtn.type = 'button'
      skipBtn.className = 'likha-tour-skip'
      skipBtn.textContent = 'Skip'
      skipBtn.onclick = () => { confirmingSkip = true; renderCard(); positionElements() }

      const navGroup = document.createElement('div')
      navGroup.className = 'likha-tour-nav'

      const backBtn = document.createElement('button')
      backBtn.type = 'button'
      backBtn.className = 'likha-tour-back'
      backBtn.textContent = 'Back'
      backBtn.disabled = isFirst
      backBtn.onclick = () => prev()

      const nextBtn = document.createElement('button')
      nextBtn.type = 'button'
      nextBtn.className = 'likha-tour-next primary'
      nextBtn.textContent = isLast ? 'Get started' : 'Next'
      nextBtn.onclick = () => next()

      navGroup.append(backBtn, nextBtn)
      footer.append(skipBtn, navGroup)
      card.append(footer)
    }
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      confirmingSkip = true
      renderCard()
      positionElements()
    } else if (event.key === 'ArrowRight' && !confirmingSkip) {
      event.preventDefault()
      next()
    } else if (event.key === 'ArrowLeft' && !confirmingSkip) {
      event.preventDefault()
      prev()
    }
  }

  const onResize = () => positionElements()

  const stop = () => {
    open = false
    confirmingSkip = false
    window.removeEventListener('resize', onResize)
    document.removeEventListener('keydown', onKeyDown, true)
    overlay?.remove()
    overlay = null
    spotlight = null
    cursor = null
    card = null
  }

  const start = (startIndex = 0) => {
    if (!steps.length) return
    stop()
    index = Math.max(0, Math.min(steps.length - 1, startIndex))
    open = true
    confirmingSkip = false

    overlay = document.createElement('div')
    overlay.className = 'likha-tour-overlay'
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    overlay.setAttribute('aria-label', 'Guided editor tutorial')

    spotlight = document.createElement('div')
    spotlight.className = 'likha-tour-spotlight'

    cursor = document.createElement('div')
    cursor.className = 'likha-tour-cursor'
    cursor.setAttribute('aria-hidden', 'true')
    cursor.innerHTML = '<span class="likha-tour-cursor-ring"></span><svg viewBox="0 0 24 24" width="24" height="24"><path d="M5 3l14 9-6.2 1.8L10 20z" fill="#0038a8" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'

    card = document.createElement('div')
    card.className = 'likha-tour-card'

    overlay.append(spotlight, cursor, card)
    document.body.append(overlay)

    renderCard()
    positionElements()
    window.addEventListener('resize', onResize)
    document.addEventListener('keydown', onKeyDown, true)
  }

  const next = () => {
    if (!open) return
    if (index >= steps.length - 1) {
      finish('completed')
      return
    }
    index++
    confirmingSkip = false
    renderCard()
    positionElements()
  }

  const prev = () => {
    if (!open || index <= 0) return
    index--
    confirmingSkip = false
    renderCard()
    positionElements()
  }

  return {
    start,
    stop,
    next,
    prev,
    isOpen: () => open,
    currentStep: () => index,
  }
}
