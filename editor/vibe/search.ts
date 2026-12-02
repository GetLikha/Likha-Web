/**
 * @fileoverview Editor-side Client-Side Site Search controller (`vibeSearch`).
 *
 * Mirrors `LocalCms` and `LocalStore`: persists `project.vibeSearch` on
 * `project:get` and restores/validates it on `project:load`.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor, ProjectData } from 'grapesjs'
import { defaultSearchConfig, SearchConfig, validateSearchConfig } from './shared/search-index'

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export class LocalSearch {
  private data: SearchConfig = defaultSearchConfig()

  constructor(editor: Editor) {
    editor.on('project:get', ({ project }: { project: ProjectData }) => {
      const def = defaultSearchConfig()
      if (
        this.data.enabled
        || this.data.placeholder !== def.placeholder
        || this.data.includeInlineHashtags !== def.includeInlineHashtags
        || this.data.maxResults !== def.maxResults
      ) {
        ;(project as Record<string, unknown>).vibeSearch = cloneJson(this.data)
      }
    })
    editor.on('project:load', ({ project }: { project: ProjectData }) => {
      const raw = (project as Record<string, unknown>).vibeSearch
      if (raw !== undefined) {
        validateSearchConfig(raw)
        this.data = cloneJson(raw)
      } else {
        this.data = defaultSearchConfig()
      }
    })
  }

  /** Returns a defensive copy of the active site's search configuration. */
  get(): SearchConfig {
    return cloneJson(this.data)
  }

  /** Validates and applies updated site search settings for this project. */
  apply(next: SearchConfig): void {
    validateSearchConfig(next)
    this.data = cloneJson(next)
  }
}
