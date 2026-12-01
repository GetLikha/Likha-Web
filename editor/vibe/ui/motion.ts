// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
// Lightweight, zero-dependency UI motion helper for 60fps performance on
// lower-end devices (GPU-compositor FLIP + keyframes, zero permanent will-change).

export type MotionPreference = 'auto' | 'reduced'

export const MOTION_STORAGE_KEY = 'likha-motion-pref'

const activeTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()

export interface RectSnapshot {
  left: number
  top: number
  width: number
  height: number
}

export function parseMotionPreference(raw: string | null | undefined): MotionPreference {
  return raw === 'reduced' ? 'reduced' : 'auto'
}

export function readMotionPreference(storage?: Pick<Storage, 'getItem'>): MotionPreference {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    return parseMotionPreference(store?.getItem(MOTION_STORAGE_KEY))
  } catch {
    return 'auto'
  }
}

export function applyMotionPreference(pref?: MotionPreference, root: HTMLElement = document.documentElement): MotionPreference {
  const resolved = pref ?? readMotionPreference()
  if (resolved === 'reduced') root.dataset.motion = 'reduced'
  else delete root.dataset.motion
  return resolved
}

export function setMotionPreference(pref: MotionPreference, storage?: Pick<Storage, 'setItem'>): MotionPreference {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    store?.setItem(MOTION_STORAGE_KEY, pref)
  } catch {
    // Ignore storage errors in private browsing.
  }
  return applyMotionPreference(pref)
}

export function isMotionReduced(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduced') return true
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }
  return false
}

/**
 * Triggers a one-shot CSS keyframe animation class cleanly and removes it once
 * done so elements never retain idle compositor layers.
 */
export function triggerMotionClass(el: HTMLElement | null | undefined, className: string, durationMs = 280): boolean {
  if (!el || isMotionReduced()) return false
  const prev = activeTimers.get(el)
  if (prev) clearTimeout(prev)
  el.classList.remove(className)
  void el.offsetWidth
  el.classList.add(className)
  const timer = setTimeout(() => {
    el.classList.remove(className)
    activeTimers.delete(el)
  }, durationMs + 30)
  activeTimers.set(el, timer)
  return true
}

/**
 * Captures the current bounding rect of the GrapesJS viewport frame before a
 * device/zoom change so playViewportFlip can smoothly GPU-morph from First -> Last.
 */
export function captureViewportSnapshot(root: Document | HTMLElement = document): RectSnapshot | null {
  if (isMotionReduced()) return null
  const el = root.querySelector<HTMLElement>('.gjs-frame-wrapper')
  if (!el) return null
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
}

/**
 * Smoothly FLIP-morphs the GrapesJS viewport wrapper from the previous rect to
 * its newly fitted rect using GPU-compositor transform only (zero layout thrash).
 */
export function animateViewportSwitch(root: Document | HTMLElement = document, previous?: RectSnapshot | null): boolean {
  if (isMotionReduced()) return false
  const el = root.querySelector<HTMLElement>('.gjs-frame-wrapper')
  if (!el) return false

  if (previous && typeof el.animate === 'function') {
    const next = el.getBoundingClientRect()
    if (next.width > 0 && next.height > 0) {
      const sx = Math.max(0.25, Math.min(4, previous.width / next.width))
      const sy = Math.max(0.25, Math.min(4, previous.height / next.height))
      const dx = (previous.left + previous.width / 2) - (next.left + next.width / 2)
      const dy = (previous.top + previous.height / 2) - (next.top + next.height / 2)
      if (Math.abs(sx - 1) > 0.01 || Math.abs(sy - 1) > 0.01 || Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        el.animate(
          [
            { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, opacity: 0.82 },
            { transform: 'translate3d(0, 0, 0) scale(1, 1)', opacity: 1 },
          ],
          { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        )
        return true
      }
    }
  }
  return triggerMotionClass(el, 'likha-viewport-morph', 260)
}

/**
 * Cross-browser smooth exit transition when clicking internal app links
 * (Dashboard <-> Editor <-> Home <-> Sign-in), working in Firefox/Zen too.
 */
export function installPageTransitions(): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (isMotionReduced()) return
    const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]')
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return
    let url: URL
    try { url = new URL(link.href, location.href) } catch { return }
    if (url.origin !== location.origin || url.href === location.href || url.hash && url.pathname === location.pathname) return
    event.preventDefault()
    document.body.classList.add('likha-page-leaving')
    setTimeout(() => { location.assign(url.href) }, 125)
  }
  const onPageShow = () => { document.body.classList.remove('likha-page-leaving') }
  document.addEventListener('click', onClick)
  window.addEventListener('pageshow', onPageShow)
  return () => {
    document.removeEventListener('click', onClick)
    window.removeEventListener('pageshow', onPageShow)
  }
}

/**
 * Applies a crisp, tightly-capped stagger delay to card grids so lists cascade
 * in smoothly without ever feeling sluggish on low-end hardware.
 */
export function staggerCards(container: HTMLElement | null | undefined, selector: string, stepMs = 32, maxDelayMs = 192): number {
  if (!container) return 0
  const nodes = container.querySelectorAll<HTMLElement>(selector)
  const reduced = isMotionReduced()
  nodes.forEach((node, index) => {
    const delay = reduced ? 0 : Math.min(index * stepMs, maxDelayMs)
    node.style.setProperty('--stagger-delay', `${delay}ms`)
  })
  return nodes.length
}
