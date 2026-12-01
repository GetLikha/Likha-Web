import { afterEach, beforeEach, describe, expect, it } from '@jest/globals'
import { Command, createCommandPalette, searchCommands } from './command-palette'
let palette: ReturnType<typeof createCommandPalette> | undefined
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
})
afterEach(() => { palette?.dispose(); palette = undefined; document.body.replaceChildren() })
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
describe('command search', () => {
  it('finds pages, features and native settings by multiple terms without mutating command order', () => {
    const commands: Command[] = [
      { id: 'cms', label: 'Content collections', section: 'Tools', keywords: 'CMS', run() { /* command */ } },
      { id: 'page', label: 'About us', section: 'Open page', run() { /* command */ } },
      { id: 'padding', label: 'Padding', section: 'Style · Spacing', keywords: 'padding-top', run() { /* command */ } },
    ]
    expect(searchCommands(commands, 'page about').map(command => command.id)).toEqual(['page'])
    expect(searchCommands(commands, 'cms')[0].id).toBe('cms')
    expect(searchCommands(commands, 'style padding')[0].id).toBe('padding')
    expect(searchCommands(commands, 'unknown')).toEqual([])
    expect(commands[0].id).toBe('cms')
  })
  it('opens through Ctrl+K, skips disabled commands, executes Enter and restores focus', async () => {
    const trigger = document.createElement('button'); trigger.textContent = 'Search'; document.body.append(trigger); trigger.focus()
    let executed = ''
    palette = createCommandPalette(() => [
      { id: 'disabled', label: 'Unavailable', section: 'Tools', disabled: () => true, run: () => { executed = 'bad' } },
      { id: 'home', label: 'Home', section: 'Open page', run: () => { executed = 'home' } },
      { id: 'about', label: 'About', section: 'Open page', run: () => { executed = 'about' } },
    ], error => { throw error })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))
    const input = document.querySelector<HTMLInputElement>('[role="combobox"]')!
    expect(document.querySelector('dialog')!.open).toBe(true)
    expect(document.activeElement).toBe(input)
    expect(input.getAttribute('aria-activedescendant')).toBe('vibe-command-1')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await tick()
    expect(executed).toBe('about')
    expect(document.querySelector('dialog')!.open).toBe(false)
    expect(document.activeElement).toBe(trigger)
  })
  it('refreshes dynamic page names each time and handles empty results and Escape', () => {
    let name = 'Original page'
    palette = createCommandPalette(() => [{ id: 'page', label: name, section: 'Open page', run() { /* command */ } }], () => { /* errors rendered by caller */ })
    palette.open()
    const input = document.querySelector<HTMLInputElement>('[role="combobox"]')!
    input.value = 'missing'; input.dispatchEvent(new Event('input'))
    expect(document.querySelector('[role="listbox"]')!.children).toHaveLength(0)
    expect(input.hasAttribute('aria-activedescendant')).toBe(false)
    document.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }))
    name = 'Renamed page'; palette.open()
    expect(document.querySelector('[role="option"]')!.textContent).toContain('Renamed page')
  })
  it('renders labels as text and reports rejected actions without executing markup', async () => {
    let error: unknown
    palette = createCommandPalette(() => [{ id: 'unsafe-name', label: '<img src=x onerror=bad()>', section: 'Open page', run: () => Promise.reject(new Error('Could not open site')) }], caught => { error = caught })
    palette.open()
    expect(document.querySelector('[role="option"] img')).toBeNull()
    document.querySelector<HTMLElement>('[role="option"]')!.click()
    await tick()
    expect((error as Error).message).toBe('Could not open site')
  })
})
