/**
 * @fileoverview Editor-side Zero-Backend Storefront controller (`vibeStore`).
 *
 * Mirrors `LocalCms` (`editor/vibe/cms.ts`): persists `project.vibeStore` on
 * `project:get`, restores and validates it on `project:load`, and live-syncs
 * every `[data-likha-store-grid]` block across all pages when products or
 * checkout settings change.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Component, Editor, ProjectData } from 'grapesjs'
import { emptyStore, StoreData, storeGridHtml, validateStore } from './shared/store-data'

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export class LocalStore {
  private data: StoreData = emptyStore()

  constructor(private editor: Editor) {
    editor.on('project:get', ({ project }: { project: ProjectData }) => {
      if (this.data.products.length || this.data.storeName !== 'My Store') {
        ;(project as Record<string, unknown>).vibeStore = cloneJson(this.data)
      }
    })
    editor.on('project:load', ({ project }: { project: ProjectData }) => {
      const raw = (project as Record<string, unknown>).vibeStore
      if (raw !== undefined) {
        validateStore(raw)
        this.data = cloneJson(raw)
      } else {
        this.data = emptyStore()
      }
    })
  }

  /** Returns a defensive copy of the current storefront catalog. */
  get(): StoreData {
    return cloneJson(this.data)
  }

  /** Validates and applies updated catalog data, re-rendering any embedded product grids. */
  apply(next: StoreData): void {
    validateStore(next)
    const previous = this.data
    try {
      this.data = cloneJson(next)
      const gridMarkup = storeGridHtml(this.data)
      const visit = (component: Component) => {
        const attrs = component.getAttributes?.() ?? {}
        if ('data-likha-store-grid' in attrs || component.get('vibeStoreGrid')) {
          component.replaceWith(gridMarkup)
          return
        }
        component.components().forEach(visit)
      }
      for (const page of this.editor.Pages.getAll()) {
        const main = page.getMainComponent()
        if (main) visit(main)
      }
    } catch (error) {
      this.data = previous
      throw error
    }
  }

  /** Returns the current live HTML grid snippet ready to insert into the active page. */
  renderGridHtml(): string {
    return storeGridHtml(this.data)
  }
}
