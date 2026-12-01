import { jest } from '@jest/globals'
import {
  createOnboardingTour,
  EDITOR_TOUR_STEPS,
  MAX_TOUR_STEPS,
  readTourStatus,
  shouldAutoStartTour,
  TOUR_STORAGE_KEY,
} from './onboarding-tour'

describe('First-time guided editor tutorial', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  function createFakeStorage() {
    const map = new Map<string, string>()
    return {
      map,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, v) },
    }
  }

  test('has between 1 and 10 focused steps and runs only once for new users', () => {
    expect(EDITOR_TOUR_STEPS.length).toBeGreaterThan(0)
    expect(EDITOR_TOUR_STEPS.length).toBeLessThanOrEqual(MAX_TOUR_STEPS)

    const storage = createFakeStorage()
    expect(shouldAutoStartTour(storage)).toBe(true)
    expect(readTourStatus(storage)).toBe('pending')

    const onFinish = jest.fn()
    const tour = createOnboardingTour({
      steps: EDITOR_TOUR_STEPS.slice(0, 3),
      storage,
      onFinish,
    })

    tour.start()
    expect(tour.isOpen()).toBe(true)
    expect(document.querySelector('.likha-tour-counter')?.textContent).toBe('Step 1 of 3')
    expect(document.querySelector('.likha-tour-spotlight')).not.toBeNull()
    expect(document.querySelector('.likha-tour-cursor')).not.toBeNull()
    expect(document.querySelector('.likha-tour-media svg')).not.toBeNull()

    const backBtn = document.querySelector<HTMLButtonElement>('.likha-tour-back')!
    expect(backBtn.disabled).toBe(true)

    // Step 1 -> Step 2 -> Step 1 -> Step 2 -> Step 3 -> Complete
    document.querySelector<HTMLButtonElement>('.likha-tour-next')!.click()
    expect(document.querySelector('.likha-tour-counter')?.textContent).toBe('Step 2 of 3')
    document.querySelector<HTMLButtonElement>('.likha-tour-back')!.click()
    expect(document.querySelector('.likha-tour-counter')?.textContent).toBe('Step 1 of 3')

    tour.next()
    tour.next()
    expect(document.querySelector('.likha-tour-counter')?.textContent).toBe('Step 3 of 3')
    expect(document.querySelector('.likha-tour-next')?.textContent).toBe('Get started')

    document.querySelector<HTMLButtonElement>('.likha-tour-next')!.click()
    expect(tour.isOpen()).toBe(false)
    expect(onFinish).toHaveBeenCalledWith('completed')
    expect(storage.map.get(TOUR_STORAGE_KEY)).toBe('completed')
    expect(shouldAutoStartTour(storage)).toBe(false)
  })

  test('shows an "Are you sure" confirmation prompt before skipping the tutorial', () => {
    const storage = createFakeStorage()
    const onFinish = jest.fn()
    const tour = createOnboardingTour({
      steps: EDITOR_TOUR_STEPS.slice(0, 4),
      storage,
      onFinish,
    })

    tour.start()
    document.querySelector<HTMLButtonElement>('.likha-tour-skip')!.click()

    // Inline confirmation prompt appears and tour stays open until confirmed
    expect(tour.isOpen()).toBe(true)
    expect(document.querySelector('.likha-tour-confirm')?.textContent).toContain('Are you sure')
    expect(shouldAutoStartTour(storage)).toBe(true)

    // Clicking "Continue tour" dismisses prompt without skipping
    const continueBtn = document.querySelector<HTMLButtonElement>('.likha-tour-confirm-actions button:first-child')!
    continueBtn.click()
    expect(document.querySelector('.likha-tour-confirm')).toBeNull()
    expect(tour.isOpen()).toBe(true)

    // Clicking Skip -> "Yes, skip" skips and persists status so it will not auto-run again
    document.querySelector<HTMLButtonElement>('.likha-tour-skip')!.click()
    document.querySelector<HTMLButtonElement>('.likha-tour-skip-confirm')!.click()
    expect(tour.isOpen()).toBe(false)
    expect(onFinish).toHaveBeenCalledWith('skipped')
    expect(storage.map.get(TOUR_STORAGE_KEY)).toBe('skipped')
    expect(shouldAutoStartTour(storage)).toBe(false)
  })
})
