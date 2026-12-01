import { afterEach, describe, expect, it } from '@jest/globals'
import grapesjs, { Editor } from 'grapesjs'
import { deleteUserComponent, detachComponentInstance, isDetachableInstance, listUserComponents, renameComponent } from './components-manager'

let editor: Editor
afterEach(() => { editor?.destroy() })

describe('reusable components manager', () => {
  it('lists user components with instance counts, renames, detaches, and deletes safely', () => {
    editor = grapesjs.init({ headless: true, storageManager: false, telemetry: false })
    editor.setComponents('<main><div class="card"><h3>Feature</h3></div></main>')
    const card = editor.getWrapper()!.components().at(0).components().at(0)
    const symbol = editor.Components.addSymbol(card)
    renameComponent(symbol, 'Feature Card')

    const second = editor.Components.addSymbol(symbol)
    editor.getWrapper()!.components().at(0).append(second)

    const listed = listUserComponents(editor)
    expect(listed).toHaveLength(1)
    expect(listed[0].name).toBe('Feature Card')
    expect(listed[0].instanceCount).toBe(2)

    expect(isDetachableInstance(editor, second)).toBe(true)
    expect(detachComponentInstance(editor, second)).toBe(true)
    expect(isDetachableInstance(editor, second)).toBe(false)
    expect(listUserComponents(editor)[0].instanceCount).toBe(1)

    deleteUserComponent(editor, symbol)
    expect(listUserComponents(editor)).toHaveLength(0)
    // Content remains intact on the page after unlinking/deleting the component definition.
    expect(editor.getWrapper()!.components().at(0).components().length).toBe(2)
  })
})
