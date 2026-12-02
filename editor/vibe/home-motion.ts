// Likha Web — Copyright (c) 2026 Asensado / Likha. AGPL-3.0-only.
// Motion and interaction controller for the Likha Web product homepage:
// - Scroll-linked progress, sticky narrative choreography, and parallax variables
// - Smooth spring-damped 3D tilt driven by mouse pointer or phone gyroscope
// - Interactive responsive breakpoint playground and template card tilt
// - Full prefers-reduced-motion compliance and automatic idle rAF sleep

export interface TiltVector {
  x: number // normalized -1..1 (horizontal tilt / roll)
  y: number // normalized -1..1 (vertical tilt / pitch)
}

export interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function lerp(current: number, target: number, factor: number): number {
  return current + (target - current) * factor
}

/**
 * Computes normalized 0..1 scroll progress for a sticky scroll track.
 * 0 when track top reaches viewport top; 1 when track bottom reaches viewport bottom.
 */
export function computeScrollProgress(
  trackTop: number,
  trackHeight: number,
  viewportHeight: number,
): number {
  const scrollable = trackHeight - viewportHeight
  if (scrollable <= 0) return 0
  return clamp(-trackTop / scrollable, 0, 1)
}

/**
 * Maps pointer coordinates inside a bounding rect to a normalized -1..1 tilt vector.
 */
export function computeTiltFromPointer(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): TiltVector {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 }
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1
  const ny = ((clientY - rect.top) / rect.height) * 2 - 1
  return { x: clamp(nx, -1, 1), y: clamp(ny, -1, 1) }
}

/**
 * Maps DeviceOrientationEvent gamma (left/right, -90..90) and beta (front/back, -180..180)
 * relative to a natural handheld viewing angle (~45 deg beta) into a normalized -1..1 vector.
 */
export function computeTiltFromOrientation(
  gamma: number | null,
  beta: number | null,
  neutralBeta = 45,
): TiltVector {
  const gx = typeof gamma === 'number' && Number.isFinite(gamma) ? clamp(gamma / 30, -1, 1) : 0
  const by = typeof beta === 'number' && Number.isFinite(beta) ? clamp((beta - neutralBeta) / 30, -1, 1) : 0
  return { x: gx, y: by }
}

/**
 * Maps 0..1 progress to a 0-based chapter index.
 */
export function chapterFromProgress(progress: number, chapterCount: number): number {
  if (chapterCount <= 1) return 0
  const clamped = clamp(progress, 0, 0.9999)
  return Math.floor(clamped * chapterCount)
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function initHomeInteractions(doc: Document = document): () => void {
  const cleanups: Array<() => void> = []
  const reduced = prefersReducedMotion()

  // 1. Global scroll progress bar & nav elevation
  const nav = doc.querySelector<HTMLElement>('.lw-nav')
  const progressBar = doc.querySelector<HTMLElement>('.lw-nav-progress')
  const heroStage = doc.querySelector<HTMLElement>('.lw-hero-stage')
  const heroFrame = doc.querySelector<HTMLElement>('.lw-stage-frame')
  const heroGlow = doc.querySelector<HTMLElement>('.lw-hero-glow')
  const storyTrack = doc.querySelector<HTMLElement>('.lw-story-track')
  const storySteps = Array.from(doc.querySelectorAll<HTMLElement>('[data-story-step]'))
  const storyPanels = Array.from(doc.querySelectorAll<HTMLElement>('[data-story-panel]'))
  const storyFill = doc.querySelector<HTMLElement>('.lw-story-rail-fill')

  let activeChapter = 0
  let manualChapterOverride = false

  function setActiveChapter(index: number) {
    const safeIndex = clamp(index, 0, Math.max(0, storySteps.length - 1))
    if (safeIndex === activeChapter && storySteps[safeIndex]?.classList.contains('is-active')) return
    activeChapter = safeIndex
    storySteps.forEach((step, idx) => {
      const isCurrent = idx === safeIndex
      step.classList.toggle('is-active', isCurrent)
      step.setAttribute('aria-selected', isCurrent ? 'true' : 'false')
    })
    storyPanels.forEach((panel, idx) => {
      const isCurrent = idx === safeIndex
      panel.classList.toggle('is-active', isCurrent)
      panel.setAttribute('aria-hidden', isCurrent ? 'false' : 'true')
    })
    if (storyFill && storySteps.length > 0) {
      const pct = ((safeIndex + 1) / storySteps.length) * 100
      storyFill.style.setProperty('--story-pct', `${pct}%`)
    }
  }

  // Click / keyboard support on story chapter tabs
  storySteps.forEach((step, idx) => {
    const onSelect = () => {
      manualChapterOverride = true
      setActiveChapter(idx)
    }
    step.addEventListener('click', onSelect)
    cleanups.push(() => step.removeEventListener('click', onSelect))
  })

  // 2. Smooth 3D tilt (Mouse + Phone Gyroscope) with idle rAF sleep
  const tiltTarget: TiltVector = { x: 0, y: 0 }
  const tiltCurrent: TiltVector = { x: 0, y: 0 }
  let heroScrollFlatten = 0
  let rafId = 0

  function applyStageTransform() {
    if (!heroFrame) return
    const damping = 1 - heroScrollFlatten * 0.85
    const rotY = tiltCurrent.x * 11 * damping
    const rotX = -tiltCurrent.y * 8 * damping
    const scale = 0.94 + heroScrollFlatten * 0.06
    const liftY = (1 - heroScrollFlatten) * 18
    heroFrame.style.setProperty('--rx', `${rotX.toFixed(2)}deg`)
    heroFrame.style.setProperty('--ry', `${rotY.toFixed(2)}deg`)
    heroFrame.style.setProperty('--stage-scale', scale.toFixed(4))
    heroFrame.style.setProperty('--stage-y', `${liftY.toFixed(1)}px`)
    heroFrame.style.setProperty('--sheen-x', `${(50 + tiltCurrent.x * 38).toFixed(1)}%`)
    heroFrame.style.setProperty('--sheen-y', `${(35 + tiltCurrent.y * 32).toFixed(1)}%`)
    if (heroGlow) {
      heroGlow.style.setProperty('--glow-x', `${(50 + tiltCurrent.x * 22).toFixed(1)}%`)
      heroGlow.style.setProperty('--glow-y', `${(38 + tiltCurrent.y * 18).toFixed(1)}%`)
    }
  }

  function tickTilt() {
    tiltCurrent.x = lerp(tiltCurrent.x, tiltTarget.x, 0.09)
    tiltCurrent.y = lerp(tiltCurrent.y, tiltTarget.y, 0.09)
    applyStageTransform()
    const settled = Math.abs(tiltCurrent.x - tiltTarget.x) < 0.002
      && Math.abs(tiltCurrent.y - tiltTarget.y) < 0.002
    if (settled) {
      rafId = 0
      return
    }
    rafId = window.requestAnimationFrame(tickTilt)
  }

  function scheduleTilt() {
    if (reduced || rafId !== 0) return
    rafId = window.requestAnimationFrame(tickTilt)
  }

  // Pointer tracking for hero 3D showcase
  const heroSection = doc.querySelector<HTMLElement>('.lw-hero')
  if (heroSection && !reduced) {
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      const rect = heroSection.getBoundingClientRect()
      const vec = computeTiltFromPointer(event.clientX, event.clientY, rect)
      tiltTarget.x = vec.x
      tiltTarget.y = vec.y
      scheduleTilt()
    }
    const onPointerLeave = () => {
      tiltTarget.x = 0
      tiltTarget.y = 0
      scheduleTilt()
    }
    heroSection.addEventListener('pointermove', onPointerMove, { passive: true })
    heroSection.addEventListener('pointerleave', onPointerLeave, { passive: true })
    cleanups.push(() => {
      heroSection.removeEventListener('pointermove', onPointerMove)
      heroSection.removeEventListener('pointerleave', onPointerLeave)
    })
  }

  // Desktop mouse-hover 3D tilt only — never prompt mobile visitors for motion permissions.

  // 3. Scroll-driven choreography (sticky chapter tracking disabled on <= 960px mobile)
  let scrollRaf = 0
  function updateOnScroll() {
    scrollRaf = 0
    const scrollY = window.scrollY || doc.documentElement.scrollTop || 0
    const docHeight = doc.documentElement.scrollHeight - window.innerHeight
    const pageProgress = docHeight > 0 ? clamp(scrollY / docHeight, 0, 1) : 0

    if (nav) nav.classList.toggle('is-scrolled', scrollY > 18)
    if (progressBar) progressBar.style.transform = `scaleX(${pageProgress.toFixed(4)})`

    if (heroStage && !reduced) {
      const rect = heroStage.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const progress = clamp((vh * 0.72 - rect.top) / (vh * 0.65), 0, 1)
      heroScrollFlatten = progress
      applyStageTransform()
    }

    const isDesktopViewport = (window.innerWidth || 1200) > 960
    const vh = window.innerHeight || 800
    if (storyTrack && storySteps.length > 0 && isDesktopViewport && storyTrack.offsetHeight > vh * 1.4) {
      const rect = storyTrack.getBoundingClientRect()
      const progress = computeScrollProgress(rect.top, rect.height, vh)
      // Only update active chapter while the visitor is actively inside the sticky track.
      if (rect.top <= 0 && rect.bottom >= vh) {
        if (manualChapterOverride) manualChapterOverride = false
        setActiveChapter(chapterFromProgress(progress, storySteps.length))
      }
      if (storyFill && !reduced) {
        storyFill.style.setProperty('--story-pct', `${Math.max(12, progress * 100).toFixed(1)}%`)
      }
    }
  }

  const onScroll = () => {
    if (scrollRaf !== 0) return
    scrollRaf = window.requestAnimationFrame(updateOnScroll)
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  cleanups.push(() => {
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onScroll)
    if (scrollRaf !== 0) window.cancelAnimationFrame(scrollRaf)
    if (rafId !== 0) window.cancelAnimationFrame(rafId)
  })
  updateOnScroll()

  // 4. Scroll-reveal animations via IntersectionObserver
  const revealNodes = Array.from(doc.querySelectorAll<HTMLElement>('[data-reveal]'))
  if (reduced || typeof IntersectionObserver === 'undefined') {
    revealNodes.forEach(node => node.classList.add('is-visible'))
  } else {
    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.14, rootMargin: '0px 0px -40px 0px' },
    )
    revealNodes.forEach(node => observer.observe(node))
    cleanups.push(() => observer.disconnect())
  }

  // 5. Interactive Responsive Breakpoint Playground
  const deviceButtons = Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-device-width]'))
  const widthSlider = doc.querySelector<HTMLInputElement>('[data-device-slider]')
  const widthReadout = doc.querySelector<HTMLElement>('[data-device-readout]')
  const columnsReadout = doc.querySelector<HTMLElement>('[data-device-columns]')
  const previewFrame = doc.querySelector<HTMLElement>('[data-device-frame]')

  function applyDeviceWidth(widthPx: number, animate = true) {
    const clamped = clamp(Math.round(widthPx), 320, 1280)
    const mode = clamped < 560 ? 'mobile' : clamped < 900 ? 'tablet' : 'desktop'
    const cols = mode === 'mobile' ? '1' : mode === 'tablet' ? '2' : '3'
    // Map 320..1280px cleanly to 46%..100% of the preview container for smooth visual scaling.
    const pct = 46 + ((clamped - 320) / (1280 - 320)) * 54

    if (previewFrame) {
      previewFrame.classList.toggle('is-dragging', !animate)
      previewFrame.style.setProperty('--playground-width', `${clamped}px`)
      previewFrame.style.setProperty('--playground-pct', `${pct.toFixed(1)}%`)
      previewFrame.dataset.mode = mode
    }
    if (widthReadout) widthReadout.textContent = `${clamped} px`
    if (columnsReadout) columnsReadout.textContent = `${cols} ${cols === '1' ? 'column' : 'columns'}`
    if (widthSlider && Number(widthSlider.value) !== clamped) {
      widthSlider.value = String(clamped)
    }
    deviceButtons.forEach(btn => {
      const targetMode = btn.dataset.deviceMode
      const active = targetMode === mode
      btn.classList.toggle('is-active', active)
      btn.setAttribute('aria-pressed', active ? 'true' : 'false')
    })
  }

  deviceButtons.forEach(btn => {
    const onClick = () => {
      const w = Number(btn.dataset.deviceWidth)
      if (Number.isFinite(w)) applyDeviceWidth(w, true)
    }
    btn.addEventListener('click', onClick)
    cleanups.push(() => btn.removeEventListener('click', onClick))
  })

  if (widthSlider) {
    const onInput = () => {
      const w = Number(widthSlider.value)
      if (Number.isFinite(w)) applyDeviceWidth(w, false)
    }
    const onChange = () => {
      previewFrame?.classList.remove('is-dragging')
    }
    widthSlider.addEventListener('input', onInput)
    widthSlider.addEventListener('change', onChange)
    cleanups.push(() => {
      widthSlider.removeEventListener('input', onInput)
      widthSlider.removeEventListener('change', onChange)
    })
  }
  const initialDeviceWidth = (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth < 600) ? 390 : 1280
  applyDeviceWidth(initialDeviceWidth, false)

  // 6. Subtle 3D magnetic tilt on Template & Bento cards (desktop pointer only)
  if (!reduced) {
    const tiltCards = Array.from(doc.querySelectorAll<HTMLElement>('[data-tilt-card]'))
    tiltCards.forEach(card => {
      const onMove = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return
        const vec = computeTiltFromPointer(event.clientX, event.clientY, card.getBoundingClientRect())
        card.style.setProperty('--card-rx', `${(-vec.y * 5).toFixed(2)}deg`)
        card.style.setProperty('--card-ry', `${(vec.x * 6).toFixed(2)}deg`)
        card.style.setProperty('--card-gx', `${(50 + vec.x * 40).toFixed(1)}%`)
        card.style.setProperty('--card-gy', `${(50 + vec.y * 40).toFixed(1)}%`)
      }
      const onLeave = () => {
        card.style.setProperty('--card-rx', '0deg')
        card.style.setProperty('--card-ry', '0deg')
      }
      card.addEventListener('pointermove', onMove, { passive: true })
      card.addEventListener('pointerleave', onLeave, { passive: true })
      cleanups.push(() => {
        card.removeEventListener('pointermove', onMove)
        card.removeEventListener('pointerleave', onLeave)
      })
    })
  }

  return () => {
    cleanups.forEach(fn => fn())
  }
}

export type HomeTheme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'silex-vibe-theme'
const THEME_COLORS: Record<HomeTheme, string> = {
  light: '#ffffff',
  dark: '#050608',
}

function readSavedTheme(): HomeTheme | null {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : null
  } catch {
    return null
  }
}

function writeSavedTheme(theme: HomeTheme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    /* appearance still works without storage */
  }
}

export function resolveHomeTheme(saved: string | null, systemPrefersDark: boolean): HomeTheme {
  if (saved === 'light' || saved === 'dark') return saved
  return systemPrefersDark ? 'dark' : 'light'
}

/**
 * Keeps the homepage synchronized with OS light/dark preference (`prefers-color-scheme`),
 * saved theme preference (`silex-vibe-theme`), `<meta name="theme-color">`, and the navbar toggle.
 */
export function initHomeThemeSync(doc: Document = document): () => void {
  const cleanups: Array<() => void> = []
  const media = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null
  const toggleBtn = doc.querySelector<HTMLButtonElement>('[data-theme-toggle]')
  const themeMeta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]')

  function apply(theme: HomeTheme) {
    doc.documentElement.dataset.theme = theme
    if (themeMeta) themeMeta.content = THEME_COLORS[theme]
    if (toggleBtn) {
      const isDark = theme === 'dark'
      toggleBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false')
      toggleBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode')
      toggleBtn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode'
    }
  }

  function syncFromEnvironment() {
    apply(resolveHomeTheme(readSavedTheme(), Boolean(media?.matches)))
  }

  syncFromEnvironment()

  if (media) {
    const onMediaChange = (event: MediaQueryListEvent) => {
      if (readSavedTheme() === null) {
        apply(event.matches ? 'dark' : 'light')
      }
    }
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onMediaChange)
      cleanups.push(() => media.removeEventListener('change', onMediaChange))
    }
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) syncFromEnvironment()
  }
  window.addEventListener('storage', onStorage)
  cleanups.push(() => window.removeEventListener('storage', onStorage))

  if (toggleBtn) {
    const onToggle = () => {
      const current: HomeTheme = doc.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
      const next: HomeTheme = current === 'dark' ? 'light' : 'dark'
      writeSavedTheme(next)
      apply(next)
    }
    toggleBtn.addEventListener('click', onToggle)
    cleanups.push(() => toggleBtn.removeEventListener('click', onToggle))
  }

  return () => {
    cleanups.forEach(fn => fn())
  }
}
