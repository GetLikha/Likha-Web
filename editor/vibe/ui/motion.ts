// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
// Lightweight, zero-dependency UI motion helper for 60fps performance on
// lower-end devices (GPU-compositor classes only, zero permanent will-change).

export type MotionPreference = 'auto' | 'reduced'

export const MOTION_STORAGE_KEY = 'likha-motion-pref'

const activeTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()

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
export function triggerMotionClass(el: HTMLElement | null | undefined, className: string, durationMs = 240): boolean {
  if (!el || isMotionReduced()) return false
  const prev = activeTimers.get(el)
  if (prev) clearTimeout(prev)
  el.classList.remove(className)
  // Force a single cheap style flush only on the target node to restart keyframes.
  void el.offsetWidth
  el.classList.add(className)
  const timer = setTimeout(() => {
    el.classList.remove(className)
    activeTimers.delete(el)
  }, durationMs + 20)
  activeTimers.set(el, timer)
  return true
}

/**
 * Plays a GPU-only spring morph on the GrapesJS viewport wrapper after
 * fitCanvas() has already measured exact frame dimensions.
 */
export function animateViewportSwitch(root: Document | HTMLElement = document): boolean {
  const frameWrapper = root.querySelector<HTMLElement>('.gjs-frame-wrapper')
  return triggerMotionClass(frameWrapper, 'likha-viewport-morph', 230)
}

/**
 * Applies a crisp, tightly-capped stagger delay to card grids so lists cascade
 * in smoothly without ever feeling sluggish on low-end hardware.
 */
export function staggerCards(container: HTMLElement | null | undefined, selector: string, stepMs = 28, maxDelayMs = 168): number {
  if (!container) return 0
  const nodes = container.querySelectorAll<HTMLElement>(selector)
  const reduced = isMotionReduced()
  nodes.forEach((node, index) => {
    const delay = reduced ? 0 : Math.min(index * stepMs, maxDelayMs)
    node.style.setProperty('--stagger-delay', `${delay}ms`)
  })
  return nodes.length
}
