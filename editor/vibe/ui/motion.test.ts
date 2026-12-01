import { jest } from '@jest/globals'
import {
  animateViewportSwitch,
  applyMotionPreference,
  MOTION_STORAGE_KEY,
  parseMotionPreference,
  readMotionPreference,
  setMotionPreference,
  staggerCards,
  triggerMotionClass,
} from './motion'

describe('Lightweight UI motion system', () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion
    document.body.innerHTML = ''
    jest.useRealTimers()
  })

  test('parses, persists, and applies motion preference cleanly', () => {
    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
    }
    expect(parseMotionPreference('reduced')).toBe('reduced')
    expect(parseMotionPreference('auto')).toBe('auto')
    expect(parseMotionPreference('invalid')).toBe('auto')
    expect(readMotionPreference(fakeStorage)).toBe('auto')

    setMotionPreference('reduced', fakeStorage)
    expect(store.get(MOTION_STORAGE_KEY)).toBe('reduced')
    expect(document.documentElement.dataset.motion).toBe('reduced')

    setMotionPreference('auto', fakeStorage)
    expect(document.documentElement.dataset.motion).toBeUndefined()
  })

  test('triggers and cleans up one-shot viewport morph class and respects reduced motion', () => {
    jest.useFakeTimers()
    document.body.innerHTML = '<div class="gjs-frame-wrapper"></div>'
    const wrapper = document.querySelector<HTMLElement>('.gjs-frame-wrapper')!

    expect(animateViewportSwitch()).toBe(true)
    expect(wrapper.classList.contains('likha-viewport-morph')).toBe(true)

    jest.advanceTimersByTime(320)
    expect(wrapper.classList.contains('likha-viewport-morph')).toBe(false)

    // FLIP Web Animations API path when previous rect differs from next rect
    const animateMock = jest.fn()
    ;(wrapper as HTMLElement & { animate: unknown }).animate = animateMock
    wrapper.getBoundingClientRect = () => ({ left: 200, top: 40, width: 390, height: 700, right: 590, bottom: 740, x: 200, y: 40, toJSON: () => ({}) })
    expect(animateViewportSwitch(document, { left: 20, top: 40, width: 1280, height: 700 })).toBe(true)
    expect(animateMock).toHaveBeenCalledTimes(1)

    applyMotionPreference('reduced')
    expect(animateViewportSwitch()).toBe(false)
    expect(triggerMotionClass(wrapper, 'likha-mode-pop')).toBe(false)
    expect(wrapper.classList.contains('likha-viewport-morph')).toBe(false)
  })

  test('staggers card grids with a strict low-end cap and zeroes delay in reduced motion', () => {
    document.body.innerHTML = '<div id="grid">' + '<article class="site-card"></article>'.repeat(10) + '</div>'
    const grid = document.getElementById('grid')!

    expect(staggerCards(grid, '.site-card', 28, 168)).toBe(10)
    const cards = Array.from(grid.querySelectorAll<HTMLElement>('.site-card'))
    expect(cards[0].style.getPropertyValue('--stagger-delay')).toBe('0ms')
    expect(cards[1].style.getPropertyValue('--stagger-delay')).toBe('28ms')
    expect(cards[9].style.getPropertyValue('--stagger-delay')).toBe('168ms')

    applyMotionPreference('reduced')
    staggerCards(grid, '.site-card', 28, 168)
    expect(cards[5].style.getPropertyValue('--stagger-delay')).toBe('0ms')
  })
})
