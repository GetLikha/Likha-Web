/*
 * @jest-environment jsdom
 */
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import grapesjs, { type Component, type Editor } from 'grapesjs'
import { attachRuntimeAttributeGuard } from './editor-config'
import { createSilexCorePlugins } from './silex-plugins-adapter'

let editor: Editor | null = null

function createTestEditor(onNotify: (message: string) => void = () => {}): Editor {
  editor = grapesjs.init({
    headless: true,
    storageManager: false,
    telemetry: false,
    styleManager: {
      sectors: [
        { id: 'general', name: 'Layout', properties: ['display'] },
        {
          id: 'flex',
          name: 'Flex',
          open: false,
          properties: [
            'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-content',
            { property: 'row-gap', type: 'integer', units: ['px'] },
            { property: 'column-gap', type: 'integer', units: ['px'] },
            'flex-grow',
            { property: 'flex-shrink', type: 'number', defaults: '1', min: 0 },
            'flex-basis',
            'order',
            'align-self',
          ],
        },
        {
          id: 'grid',
          name: 'Grid',
          open: false,
          properties: [
            { property: 'grid-template-columns', type: 'base' },
            { property: 'grid-template-rows', type: 'base' },
          ],
        },
      ],
    },
    pageManager: {
      pages: [
        {
          id: 'home',
          name: 'Home',
          component: '<div class="root"><a href="./about.html">About</a><img src="https://example.com/photo.jpg" alt="Hero photo" /><ul><li>Item 1</li></ul><p>Paragraph</p></div>',
        },
        {
          id: 'about',
          name: 'About',
          component: '<section><h1>About us</h1></section>',
        },
      ],
    },
    plugins: [...createSilexCorePlugins({ onNotify })],
  })
  attachRuntimeAttributeGuard(editor, onNotify)
  editor.trigger('load')
  return editor
}

afterEach(() => {
  jest.useRealTimers()
  editor?.destroy()
  editor = null
  document.body.replaceChildren()
})

function findFirstByTag(root: Component, tagName: string): Component | undefined {
  const target = tagName.toLowerCase()
  let found: Component | undefined
  root.onAll(comp => {
    if (!found && String(comp.get('tagName') || '').toLowerCase() === target) {
      found = comp
    }
  })
  return found
}

describe('createSilexCorePlugins (Step 1A)', () => {
  it('wires img plugin: strips href from image, supports decorative alt="", and toggles Object sector', () => {
    const ed = createTestEditor()
    const wrapper = ed.Pages.getSelected()!.getMainComponent()
    const img = findFirstByTag(wrapper, 'img')!
    const paragraph = findFirstByTag(wrapper, 'p')!
    expect(img).toBeDefined()
    expect(paragraph).toBeDefined()

    const imgTraitNames = img.getTraits().map(trait => trait.getName())
    expect(imgTraitNames).toContain('alt')
    expect(imgTraitNames).toContain('decorative')
    expect(imgTraitNames).not.toContain('href')

    const objectSector = ed.StyleManager.getSector('object')
    expect(objectSector).toBeDefined()

    ed.select(img)
    expect(objectSector?.get('visible')).toBe(true)

    ed.select(paragraph)
    expect(objectSector?.get('visible')).toBe(false)

    // Verify decorative trait sets alt="" and unchecking removes alt.
    const traitsBox = document.createElement('div')
    traitsBox.append(ed.TraitManager.render() as unknown as Node)
    document.body.append(traitsBox)
    const viewer = ed.TraitManager.getTraitsViewer() as unknown as { updatedCollection(): void }
    ed.select(img)
    viewer.updatedCollection()

    const decorativeInput = traitsBox.querySelector('.gjs-trt-trait__wrp-decorative input') as HTMLInputElement | null
    const altInput = traitsBox.querySelector('.gjs-trt-trait__wrp-alt input') as HTMLInputElement | null
    expect(decorativeInput).not.toBeNull()
    expect(altInput).not.toBeNull()

    decorativeInput!.checked = true
    decorativeInput!.dispatchEvent(new Event('change', { bubbles: true }))
    expect(img.getAttributes().alt).toBe('')
    expect(altInput!.disabled).toBe(true)

    decorativeInput!.checked = false
    decorativeInput!.dispatchEvent(new Event('change', { bubbles: true }))
    expect(Object.prototype.hasOwnProperty.call(img.getAttributes(), 'alt')).toBe(false)
    expect(altInput!.disabled).toBe(false)
  })

  it('wires flex plugin: toggles flex sector/props without hiding Likha grid sector', () => {
    const ed = createTestEditor()
    const wrapper = ed.Pages.getSelected()!.getMainComponent()
    const flexBox = wrapper.components().add('<div style="display:flex"><span class="child">One</span></div>') as Component
    const child = findFirstByTag(flexBox, 'span')!
    const plain = findFirstByTag(wrapper, 'p')!

    const flexEl = document.createElement('div')
    flexEl.style.display = 'flex'
    const childEl = document.createElement('span')
    flexEl.append(childEl)
    const plainEl = document.createElement('p')
    plainEl.style.display = 'block'
    document.body.append(flexEl, plainEl)

    // Attach mock view elements so getComputedStyle reflects flex vs block in jsdom.
    ;(flexBox as unknown as { view: { el: HTMLElement } }).view = { el: flexEl }
    ;(child as unknown as { view: { el: HTMLElement } }).view = { el: childEl }
    ;(plain as unknown as { view: { el: HTMLElement } }).view = { el: plainEl }

    const flexSector = ed.StyleManager.getSector('flex')!
    const gridSector = ed.StyleManager.getSector('grid')!

    ed.select(plain)
    expect(flexSector.get('visible')).toBe(false)
    expect(gridSector.get('visible')).not.toBe(false)

    ed.select(flexBox)
    expect(flexSector.get('visible')).toBe(true)
    expect(ed.StyleManager.getProperty('flex', 'flex-direction')?.get('visible')).toBe(true)
    expect(ed.StyleManager.getProperty('flex', 'flex-grow')?.get('visible')).toBe(false)

    ed.select(child)
    expect(flexSector.get('visible')).toBe(true)
    expect(ed.StyleManager.getProperty('flex', 'flex-grow')?.get('visible')).toBe(true)
    expect(ed.StyleManager.getProperty('flex', 'flex-direction')?.get('visible')).toBe(false)
  })

  it('wires li plugin: shows List sector for ul/li and hides it for paragraphs', async () => {
    jest.useFakeTimers()
    const ed = createTestEditor()
    const wrapper = ed.Pages.getSelected()!.getMainComponent()
    const list = findFirstByTag(wrapper, 'ul')!
    const paragraph = findFirstByTag(wrapper, 'p')!

    const listSector = ed.StyleManager.getSector('list')
    expect(listSector).toBeDefined()

    ed.select(list)
    await Promise.resolve()
    expect(listSector?.get('visible')).toBe(true)
    expect(ed.StyleManager.getProperty('list', 'list-style-type')).toBeDefined()

    ed.select(paragraph)
    await Promise.resolve()
    expect(listSector?.get('visible')).toBe(false)

    jest.runOnlyPendingTimers()
  })

  it('wires internal-links plugin: rewrites links on page rename, bridges notifications on delete, and keeps runtime URL guard active', () => {
    const notifications: string[] = []
    const ed = createTestEditor(msg => notifications.push(msg))
    const home = ed.Pages.get('home')!
    const about = ed.Pages.get('about')!
    const link = findFirstByTag(home.getMainComponent(), 'a')!

    expect(link.getAttributes().href).toBe('./about.html')

    // Rename page -> internal-links updates href across pages.
    about.set('name', 'About Us')
    expect(link.getAttributes().href).toBe('./about-us.html')

    // Upstream notifications:add command is bridged to Likha's onNotify callback.
    ed.runCommand('notifications:add', { type: 'error', message: 'Broken internal link detected' })
    expect(notifications).toContain('Broken internal link detected')

    // Runtime attribute guard still strips unsafe javascript: hrefs.
    link.addAttributes({ href: 'javascript:alert(1)' })
    expect(link.getAttributes().href).toBeUndefined()
  })
})
