/**
 * @fileoverview Editor-side Local CMS controller (`vibeCms`).
 *
 * Synchronizes collection lists and published static detail pages inside
 * GrapesJS while locking generated CMS nodes from accidental canvas edits and
 * rolling back atomically if an update fails.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import type { Component, Editor, ProjectData } from 'grapesjs'
import { CmsCollection, CmsData, cmsPageId, collectionHtml, emptyCms, entryHtml, validateCms } from './cms-data'
import { syncSharedLayout } from './shared-layout'

function lockGenerated(component: Component) {
  component.set({ editable: false, selectable: false, hoverable: false, removable: false, draggable: false, copyable: false, droppable: false })
  component.components().forEach(lockGenerated)
}

export class LocalCms {
  private data: CmsData = emptyCms()
  constructor(private editor: Editor) {
    editor.on('project:get', ({ project }: { project: ProjectData }) => { project.vibeCms = structuredClone(this.data) })
    editor.on('project:load', ({ project }: { project: ProjectData }) => {
      const data = project.vibeCms ?? emptyCms()
      validateCms(data)
      this.data = structuredClone(data)
    })
  }
  get(): CmsData { return structuredClone(this.data) }
  apply(next: CmsData) {
    validateCms(next)
    const expected = new Map<string, { collection: CmsCollection; entry: CmsCollection['entries'][0] }>()
    for (const collection of next.collections) for (const entry of collection.entries) {
      if (entry.published) {
        const id = cmsPageId(collection, entry)
        if (expected.has(id)) throw new Error('CMS page ID collision. No content was changed.')
        expected.set(id, { collection, entry })
        const existing = this.editor.Pages.get(id)
        if (existing && existing.get('vibeCmsEntryId') !== entry.id) throw new Error('A regular page already uses a CMS destination ID. No content was changed.')
      }
    }
    const expectedEntries = new Set([...expected.values()].map(({ collection, entry }) => `${collection.id}:${entry.id}`))
    const regularCount = this.editor.Pages.getAll().filter(page => !page.get('vibeCmsEntryId')).length
    if (regularCount + expected.size > 100) throw new Error('Publishing these entries would exceed the project limit of 100 pages. Keep more entries as drafts.')
    // Preserve a rollback snapshot in case the engine rejects a component update.
    const previous = this.editor.getProjectData()
    const selectedId = this.editor.Pages.getSelected()?.getId()
    try {
      this.data = structuredClone(next)
      const visit = (component: Component) => {
        const id = component.get('vibeCollectionId')
        if (id) {
          const collection = this.data.collections.find(item => item.id === id)
          component.components(collection ? collectionHtml(collection) : '<p>This collection was removed. Choose another collection in the CMS panel.</p>')
          component.components().forEach(lockGenerated)
        } else component.components().forEach(visit)
      }
      for (const page of [...this.editor.Pages.getAll()]) {
        if (page.get('vibeCmsEntryId') && !expectedEntries.has(`${page.get('vibeCmsCollectionId')}:${page.get('vibeCmsEntryId')}`)) this.editor.Pages.remove(page)
      }
      for (const [id, { collection, entry }] of expected) {
        const page = this.editor.Pages.get(id) ?? this.editor.Pages.getAll().find(item => item.get('vibeCmsEntryId') === entry.id && item.get('vibeCmsCollectionId') === collection.id) ?? this.editor.Pages.add({ id, name: entry.title, component: '' })
        if (!page) throw new Error('Could not create CMS detail page.')
        page.set({ id, name: entry.title, seoTitle: entry.title, vibeCmsEntryId: entry.id, vibeCmsCollectionId: collection.id })
        // Replace only CMS-managed content, preserving hand-authored sections and shared layout.
        const root = page.getMainComponent()
        const previousBody = root.components().find((component: Component) => component.get('vibeCmsBody') || (component.get('tagName') === 'main' && component.get('selectable') === false))
        const body = root.append(entryHtml(collection, entry), previousBody ? { at: previousBody.index() } : {})[0]
        body.set('vibeCmsBody', true)
        lockGenerated(body)
        previousBody?.remove()
      }
      this.editor.Pages.getAll().forEach(page => visit(page.getMainComponent()))
      syncSharedLayout(this.editor)
      if (selectedId && this.editor.Pages.get(selectedId)) this.editor.Pages.select(selectedId)
      this.editor.trigger('vibe:cms:change')
    } catch (error) {
      this.editor.loadProjectData(previous)
      throw error
    }
  }
  insertCollection(id: string) {
    const collection = this.data.collections.find(item => item.id === id)
    if (!collection) throw new Error('Collection not found.')
    const added = this.editor.getWrapper()!.append({ tagName: 'div', name: `${collection.name} · CMS list`, vibeCollectionId: id, components: collectionHtml(collection), droppable: false })[0]
    added.components().forEach(lockGenerated)
    syncSharedLayout(this.editor)
    this.editor.select(added)
    this.editor.trigger('vibe:cms:change')
  }
}
