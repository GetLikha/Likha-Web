// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Component, Editor } from 'grapesjs'

export const HOVER_EFFECTS = [
  { id: '', label: 'None' },
  { id: 'likha-hover-lift', label: 'Lift up' },
  { id: 'likha-hover-grow', label: 'Grow slightly' },
  { id: 'likha-hover-glow', label: 'Soft glow' },
  { id: 'likha-hover-dim', label: 'Subtle fade' },
] as const

export const ENTRANCE_ANIMATIONS = [
  { id: '', label: 'None' },
  { id: 'likha-anim-fade', label: 'Fade in' },
  { id: 'likha-anim-slide-up', label: 'Slide up' },
  { id: 'likha-anim-slide-left', label: 'Slide from left' },
  { id: 'likha-anim-zoom', label: 'Zoom in' },
] as const

export const TRANSITION_SPEEDS = [
  { id: '', label: 'Default (250ms)' },
  { id: 'likha-speed-fast', label: 'Fast (150ms)' },
  { id: 'likha-speed-slow', label: 'Slow (450ms)' },
] as const

const HOVER_IDS = new Set<string>(HOVER_EFFECTS.map(x => x.id).filter(Boolean))
const ANIM_IDS = new Set<string>(ENTRANCE_ANIMATIONS.map(x => x.id).filter(Boolean))
const SPEED_IDS = new Set<string>(TRANSITION_SPEEDS.map(x => x.id).filter(Boolean))

export const INTERACTIONS_CSS = `
[class*="likha-hover-"]{transition:transform .25s ease,box-shadow .25s ease,opacity .25s ease}
.likha-speed-fast{transition-duration:.15s !important;animation-duration:.35s !important}
.likha-speed-slow{transition-duration:.45s !important;animation-duration:.9s !important}
.likha-hover-lift:hover{transform:translateY(-4px);box-shadow:0 12px 24px rgba(10,17,19,.14)}
.likha-hover-grow:hover{transform:scale(1.03)}
.likha-hover-glow:hover{box-shadow:0 0 0 4px rgba(0,56,168,.24)}
.likha-hover-dim:hover{opacity:.82}
@keyframes likhaFade{from{opacity:0}to{opacity:1}}
@keyframes likhaSlideUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}
@keyframes likhaSlideLeft{from{opacity:0;transform:translateX(-20px)}to{opacity:1;transform:none}}
@keyframes likhaZoom{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:none}}
.likha-anim-fade{animation:likhaFade .55s ease both}
.likha-anim-slide-up{animation:likhaSlideUp .6s ease both}
.likha-anim-slide-left{animation:likhaSlideLeft .6s ease both}
.likha-anim-zoom{animation:likhaZoom .55s ease both}
@media(prefers-reduced-motion:reduce){[class*="likha-hover-"],[class*="likha-anim-"]{animation:none !important;transition:none !important;transform:none !important}}
`.trim()

export interface ElementInteraction {
  hover: string
  entrance: string
  speed: string
}

export function getElementInteraction(component: Component | undefined): ElementInteraction {
  if (!component) return { hover: '', entrance: '', speed: '' }
  const classes = component.getClasses() as string[]
  return {
    hover: classes.find(c => HOVER_IDS.has(c)) || '',
    entrance: classes.find(c => ANIM_IDS.has(c)) || '',
    speed: classes.find(c => SPEED_IDS.has(c)) || '',
  }
}

export function setElementInteraction(component: Component, next: Partial<ElementInteraction>): void {
  if (next.hover !== undefined) {
    HOVER_IDS.forEach(cls => component.removeClass(cls))
    if (HOVER_IDS.has(next.hover)) component.addClass(next.hover)
  }
  if (next.entrance !== undefined) {
    ANIM_IDS.forEach(cls => component.removeClass(cls))
    if (ANIM_IDS.has(next.entrance)) component.addClass(next.entrance)
  }
  if (next.speed !== undefined) {
    SPEED_IDS.forEach(cls => component.removeClass(cls))
    if (SPEED_IDS.has(next.speed)) component.addClass(next.speed)
  }
}

export function htmlUsesInteractions(html: string): boolean {
  return /likha-(?:hover|anim|speed)-/.test(html)
}

export function syncInteractionsCanvasCss(editor: Editor): void {
  const doc = editor.Canvas?.getDocument?.()
  if (!doc?.head) return
  let tag = doc.getElementById('vibe-interactions-css') as HTMLStyleElement | null
  if (!tag) {
    tag = doc.createElement('style')
    tag.id = 'vibe-interactions-css'
    tag.textContent = INTERACTIONS_CSS
    doc.head.append(tag)
  }
}
