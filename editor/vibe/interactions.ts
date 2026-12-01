/**
 * @fileoverview Pure-CSS hover/entrance animations and optional zero-dependency
 * interactive motion runtime (`data-likha-motion` tilt/magnetic/spotlight/reveal).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Component, Editor } from 'grapesjs'

export const HOVER_EFFECTS = [
  { id: '', label: 'None' },
  { id: 'likha-hover-lift', label: 'Lift up' },
  { id: 'likha-hover-grow', label: 'Grow slightly' },
  { id: 'likha-hover-glow', label: 'Soft glow' },
  { id: 'likha-hover-dim', label: 'Subtle fade' },
  { id: 'likha-hover-float', label: 'Ambient float' },
] as const

export const ENTRANCE_ANIMATIONS = [
  { id: '', label: 'None' },
  { id: 'likha-anim-fade', label: 'Fade in' },
  { id: 'likha-anim-slide-up', label: 'Slide up' },
  { id: 'likha-anim-slide-left', label: 'Slide from left' },
  { id: 'likha-anim-zoom', label: 'Zoom in' },
  { id: 'likha-motion-scroll-reveal', label: 'Scroll reveal (on scroll)' },
  { id: 'likha-motion-typewriter', label: 'Typewriter text' },
] as const

export const INTERACTIVE_MOTION = [
  { id: '', label: 'None' },
  { id: 'likha-motion-tilt', label: '3D tilt (Mouse + Gyro)' },
  { id: 'likha-motion-magnetic', label: 'Magnetic cursor pull' },
  { id: 'likha-motion-spotlight', label: 'Cursor spotlight glow' },
  { id: 'likha-motion-parallax', label: 'Scroll parallax depth' },
] as const

export const TRANSITION_SPEEDS = [
  { id: '', label: 'Default (250ms)' },
  { id: 'likha-speed-fast', label: 'Fast (150ms)' },
  { id: 'likha-speed-slow', label: 'Slow (450ms)' },
] as const

const HOVER_IDS = new Set<string>(HOVER_EFFECTS.map(x => x.id).filter(Boolean))
const ANIM_IDS = new Set<string>(ENTRANCE_ANIMATIONS.map(x => x.id).filter(Boolean))
const MOTION_IDS = new Set<string>(INTERACTIVE_MOTION.map(x => x.id).filter(Boolean))
const SPEED_IDS = new Set<string>(TRANSITION_SPEEDS.map(x => x.id).filter(Boolean))

export const INTERACTIONS_CSS = `
@view-transition{navigation:auto}
[class*="likha-hover-"]{transition:transform .25s ease,box-shadow .25s ease,opacity .25s ease}
.likha-speed-fast{transition-duration:.15s !important;animation-duration:.35s !important}
.likha-speed-slow{transition-duration:.45s !important;animation-duration:.9s !important}
.likha-hover-lift:hover{transform:translateY(-4px);box-shadow:0 12px 24px rgba(10,17,19,.14)}
.likha-hover-grow:hover{transform:scale(1.03)}
.likha-hover-glow:hover{box-shadow:0 0 0 4px rgba(0,56,168,.24)}
.likha-hover-dim:hover{opacity:.82}
@keyframes likhaFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
.likha-hover-float{animation:likhaFloat 3.6s ease-in-out infinite}
@keyframes likhaFade{from{opacity:0}to{opacity:1}}
@keyframes likhaSlideUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}
@keyframes likhaSlideLeft{from{opacity:0;transform:translateX(-20px)}to{opacity:1;transform:none}}
@keyframes likhaZoom{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:none}}
.likha-anim-fade{animation:likhaFade .55s ease both}
.likha-anim-slide-up{animation:likhaSlideUp .6s ease both}
.likha-anim-slide-left{animation:likhaSlideLeft .6s ease both}
.likha-anim-zoom{animation:likhaZoom .55s ease both}
.likha-motion-tilt{transform-style:preserve-3d;will-change:transform;transition:transform .18s ease-out,box-shadow .25s ease;transform:perspective(900px) rotateX(var(--lm-rx,0deg)) rotateY(var(--lm-ry,0deg))}
.likha-motion-magnetic{will-change:transform;transition:transform .22s cubic-bezier(.22,1,.36,1);transform:translate3d(var(--lm-mx,0px),var(--lm-my,0px),0)}
.likha-motion-spotlight{position:relative;overflow:hidden}
.likha-motion-spotlight::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:var(--lm-so,0);transition:opacity .25s ease;background:radial-gradient(240px circle at var(--lm-sx,50%) var(--lm-sy,50%),rgba(255,255,255,.26),transparent 70%)}
.likha-motion-parallax{will-change:transform;transform:translate3d(0,var(--lm-py,0px),0)}
.likha-motion-scroll-reveal.lm-pending{opacity:0;transform:translateY(22px);transition:opacity .6s ease,transform .6s cubic-bezier(.22,1,.36,1)}
.likha-motion-scroll-reveal.lm-visible{opacity:1;transform:none}
.likha-motion-typewriter.lm-typing::after{content:"|";display:inline-block;margin-left:2px;animation:likhaBlink .75s step-end infinite}
@keyframes likhaBlink{50%{opacity:0}}
body.lm-page-leaving{opacity:0;transition:opacity .18s ease}
@media(prefers-reduced-motion:reduce){[class*="likha-hover-"],[class*="likha-anim-"],[class*="likha-motion-"]{animation:none !important;transition:none !important;transform:none !important;opacity:1 !important}.likha-motion-spotlight::after{display:none}}
`.trim()

/**
 * Audited, fixed first-party progressive enhancement runtime for exported
 * Likha Web sites and Preview. Zero user code, zero eval, full reduced-motion
 * compliance, and automatic idle rAF sleep.
 */
export const LIKHA_MOTION_RUNTIME = `(() => {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // Smooth internal page transitions
  if (!reduced) {
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#') || /^(?:mailto:|tel:|https?:)/i.test(href)) return;
      e.preventDefault();
      document.body.classList.add('lm-page-leaving');
      setTimeout(() => { window.location.assign(href); }, 180);
    });
  }

  // Scroll-triggered reveals
  const reveals = Array.from(document.querySelectorAll('.likha-motion-scroll-reveal'));
  if (!reduced && reveals.length && 'IntersectionObserver' in window) {
    reveals.forEach(el => el.classList.add('lm-pending'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('lm-visible');
          entry.target.classList.remove('lm-pending');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach(el => io.observe(el));
  }

  // Typewriter text animation (accessible: preserves full aria-label)
  const typers = Array.from(document.querySelectorAll('.likha-motion-typewriter'));
  if (!reduced && typers.length) {
    typers.forEach((el) => {
      const full = (el.textContent || '').trim();
      if (!full) return;
      el.setAttribute('aria-label', full);
      el.textContent = '';
      el.classList.add('lm-typing');
      let i = 0;
      const step = () => {
        if (i <= full.length) {
          el.textContent = full.slice(0, i++);
          setTimeout(step, 38);
        } else {
          setTimeout(() => el.classList.remove('lm-typing'), 900);
        }
      };
      step();
    });
  }

  if (reduced) return;

  // 3D Tilt (Mouse pointer + Phone Gyroscope)
  const tilts = Array.from(document.querySelectorAll('.likha-motion-tilt'));
  tilts.forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      const ny = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      el.style.setProperty('--lm-rx', (-ny * 9).toFixed(2) + 'deg');
      el.style.setProperty('--lm-ry', (nx * 11).toFixed(2) + 'deg');
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--lm-rx', '0deg');
      el.style.setProperty('--lm-ry', '0deg');
    }, { passive: true });
  });
  if (tilts.length && 'DeviceOrientationEvent' in window && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    let baseBeta = null;
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null && e.beta == null) return;
      if (baseBeta === null && typeof e.beta === 'number') baseBeta = clamp(e.beta, 15, 75);
      const gx = typeof e.gamma === 'number' ? clamp(e.gamma / 30, -1, 1) : 0;
      const by = typeof e.beta === 'number' ? clamp((e.beta - (baseBeta || 45)) / 30, -1, 1) : 0;
      tilts.forEach((el) => {
        el.style.setProperty('--lm-rx', (-by * 8).toFixed(2) + 'deg');
        el.style.setProperty('--lm-ry', (gx * 10).toFixed(2) + 'deg');
      });
    }, { passive: true });
  }

  // Magnetic cursor pull
  document.querySelectorAll('.likha-motion-magnetic').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      const ny = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      el.style.setProperty('--lm-mx', (nx * 10).toFixed(1) + 'px');
      el.style.setProperty('--lm-my', (ny * 8).toFixed(1) + 'px');
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--lm-mx', '0px');
      el.style.setProperty('--lm-my', '0px');
    }, { passive: true });
  });

  // Cursor spotlight sheen
  document.querySelectorAll('.likha-motion-spotlight').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--lm-sx', (e.clientX - r.left).toFixed(1) + 'px');
      el.style.setProperty('--lm-sy', (e.clientY - r.top).toFixed(1) + 'px');
      el.style.setProperty('--lm-so', '1');
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--lm-so', '0');
    }, { passive: true });
  });

  // Scroll parallax depth
  const parallaxes = Array.from(document.querySelectorAll('.likha-motion-parallax'));
  if (parallaxes.length) {
    let raf = 0;
    const tick = () => {
      raf = 0;
      const vh = window.innerHeight || 800;
      parallaxes.forEach((el) => {
        const r = el.getBoundingClientRect();
        const progress = clamp((r.top + r.height * 0.5) / vh - 0.5, -1, 1);
        el.style.setProperty('--lm-py', (progress * 28).toFixed(1) + 'px');
      });
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(tick); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    tick();
  }
})();
`

export interface ElementInteraction {
  hover: string
  entrance: string
  motion: string
  speed: string
}

export function getElementInteraction(component: Component | undefined): ElementInteraction {
  if (!component) return { hover: '', entrance: '', motion: '', speed: '' }
  const classes = component.getClasses() as string[]
  return {
    hover: classes.find(c => HOVER_IDS.has(c)) || '',
    entrance: classes.find(c => ANIM_IDS.has(c)) || '',
    motion: classes.find(c => MOTION_IDS.has(c)) || '',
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
  if (next.motion !== undefined) {
    MOTION_IDS.forEach(cls => component.removeClass(cls))
    if (MOTION_IDS.has(next.motion)) component.addClass(next.motion)
  }
  if (next.speed !== undefined) {
    SPEED_IDS.forEach(cls => component.removeClass(cls))
    if (SPEED_IDS.has(next.speed)) component.addClass(next.speed)
  }
}

export function htmlUsesInteractions(html: string): boolean {
  return /likha-(?:hover|anim|motion|speed)-/.test(html)
}

export function htmlUsesInteractiveRuntime(html: string): boolean {
  return /likha-motion-/.test(html)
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
