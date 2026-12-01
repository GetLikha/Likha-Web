import { afterEach, describe, expect, it } from '@jest/globals'
import { deserialize, serialize } from 'node:v8'
import grapesjs, { Editor } from 'grapesjs'
import { ComponentClipboard, buildMenuItems, deleteSelected, duplicateSelected, isEditableTarget, selectParent, wrapInContainer } from './context-menu'

Object.assign(globalThis, { structuredClone: (value: unknown) => deserialize(serialize(value)) })

let editor: Editor
function create() {
  editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
  editor.setComponents('<section id="hero"><h1 id="title">Hello</h1><p>World</p></section>')
  return editor
}

afterEach(() => { editor?.destroy() })

describe('clipboard and element actions', () => {
  it('copies and pastes a component with stripped IDs into a container or after a sibling', () => {
    const ed = create()
    const clipboard = new ComponentClipboard()
    const section = ed.getWrapper()!.components().at(0)
    const title = section.components().at(0)
    expect(clipboard.hasContent()).toBe(false)
    expect(clipboard.copy(ed, title)).toBe(true)
    expect(clipboard.hasContent()).toBe(true)

    const pasted = clipboard.paste(ed, title)
    expect(pasted).toBeDefined()
    expect(pasted!.getAttributes().id).toBeUndefined()
    expect(section.components().filter(c => c.get('tagName') === 'h1')).toHaveLength(2)
  })

  it('cuts a component and refuses to copy or delete the page wrapper or locked elements', () => {
    const ed = create()
    const clipboard = new ComponentClipboard()
    expect(clipboard.copy(ed, ed.getWrapper())).toBe(false)
    expect(deleteSelected(ed, ed.getWrapper())).toBe(false)

    const section = ed.getWrapper()!.components().at(0)
    const title = section.components().at(0)
    title.set('removable', false)
    expect(clipboard.cut(ed, title)).toBe(false)
    expect(deleteSelected(ed, title)).toBe(false)

    title.set('removable', true)
    expect(clipboard.cut(ed, title)).toBe(true)
    expect(section.components().filter(c => c.get('tagName') === 'h1')).toHaveLength(0)
    expect(clipboard.paste(ed, section)).toBeDefined()
    expect(section.components().filter(c => c.get('tagName') === 'h1')).toHaveLength(1)
  })

  it('wraps an element in a container, duplicates it, and navigates to its parent', () => {
    const ed = create()
    const section = ed.getWrapper()!.components().at(0)
    const para = section.components().at(1)
    const wrapped = wrapInContainer(ed, para)
    expect(wrapped).toBeDefined()
    expect(wrapped!.getClasses()).toContain('wrap')
    expect(wrapped!.components().filter(c => c.get('tagName') === 'p')).toHaveLength(1)

    const dup = duplicateSelected(ed, wrapped)
    expect(dup).toBeDefined()
    expect(section.components().filter(c => c.get('tagName') === 'div')).toHaveLength(2)

    ed.select(wrapped!.components().at(0))
    expect(selectParent(ed)).toBe(wrapped)
  })

  it('builds context menu items with accurate enabled/disabled states', () => {
    const ed = create()
    const clipboard = new ComponentClipboard()
    const section = ed.getWrapper()!.components().at(0)
    const title = section.components().at(0)
    ed.select(title)
    const items = buildMenuItems(ed, clipboard)
    expect(items.find(i => i.id === 'paste')!.disabled).toBe(true)
    expect(items.find(i => i.id === 'copy')!.disabled).toBe(false)
    expect(items.find(i => i.id === 'move-up')!.disabled).toBe(true)
    expect(items.find(i => i.id === 'move-down')!.disabled).toBe(false)
  })

  it('detects editable targets so shortcuts do not hijack inputs or contenteditable text', () => {
    const input = document.createElement('input')
    const div = document.createElement('div')
    expect(isEditableTarget(input)).toBe(true)
    expect(isEditableTarget(div)).toBe(false)
  })
})
