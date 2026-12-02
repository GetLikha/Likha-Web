/**
 * @fileoverview Isolated, lazy-loaded hooks for frozen platform features
 * (Plugins tab, AI Assistant, Site Search, Storefront, Collaboration, Direct
 * Publishing).
 *
 * Every integration is gated behind `editor/vibe/shared/feature-flags.ts` and
 * dynamically imported only when explicitly enabled so frozen platform modules
 * never initialize, execute background work, or bloat the core editor bundle
 * during Core Stabilization (Phases 1–7).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import type { ProjectRecord, ProjectRepository } from '../project-store'
import type { CollabChatMessage, CollabClient } from '../collab-client'
import type { LocalSearch } from '../search'
import type { LocalStore } from '../store'
import type { DialogUi } from './dialog-helpers'
import { $ } from '../shared/dom'
import { isFeatureEnabled } from '../shared/feature-flags'
import { isPluginEnabled } from '../plugin-host'

export interface FrozenEditorHost {
  editor: Editor
  ui: DialogUi
  store: ProjectRepository
  getCurrent: () => ProjectRecord
  isClean: () => boolean
  openProject: (project: ProjectRecord) => Promise<void>
  insert: (content: string | Record<string, unknown>) => void
  changed: () => void
}

export interface FrozenEditorIntegrations {
  hasSearch: boolean
  openPluginsTab: () => void
  syncSearchSelection: (editable: boolean) => void
  bindAiButton: () => void
  getContextMenuAiHandler: () => ((anchor: { x: number; y: number }) => void) | undefined
  connectCloudFeatures: (account: { id: string }) => void
  dispose: () => void
}

/**
 * Initializes only the platform integrations explicitly enabled in
 * `DEFAULT_FEATURE_FLAGS`. When all frozen flags are `false` (default),
 * performs zero dynamic imports, zero background connections, and hides
 * all frozen UI controls.
 */
export function createFrozenIntegrations(host: FrozenEditorHost): FrozenEditorIntegrations {
  let localSearch: LocalSearch | undefined
  let localStore: LocalStore | undefined
  let collab: CollabClient | undefined
  let liveChatAppend: ((msg: CollabChatMessage) => void) | undefined
  let closeAiFn: (() => void) | undefined

  const pluginsTabBtn = document.querySelector<HTMLElement>('[data-tab="plugins"]')
  if (pluginsTabBtn) pluginsTabBtn.hidden = !isFeatureEnabled('pluginMarketplace')

  if (isFeatureEnabled('siteSearch')) {
    const searchSection = document.getElementById('search-settings-section')
    if (searchSection) searchSection.hidden = false
    void import('../search').then(({ LocalSearch: SearchCtor }) => {
      localSearch = new SearchCtor(host.editor)
    })
    const syncSearchAttr = (attr: string, val: string) => {
      const sel = host.editor.getSelected()
      if (!sel || sel === host.editor.getWrapper()) return
      const next = { ...(sel.getAttributes?.() ?? {}) }
      if (val.trim()) next[attr] = val.trim()
      else delete next[attr]
      sel.setAttributes(next)
      host.changed()
    }
    const tagsInput = document.getElementById('search-tags-input') as HTMLInputElement | null
    const targetInput = document.getElementById('search-target-input') as HTMLInputElement | null
    const exclInput = document.getElementById('search-exclude-check') as HTMLInputElement | null
    if (tagsInput) tagsInput.onchange = () => syncSearchAttr('data-likha-tags', tagsInput.value)
    if (targetInput) targetInput.onchange = () => syncSearchAttr('data-likha-search-target', targetInput.value)
    if (exclInput) exclInput.onchange = () => syncSearchAttr('data-likha-search', exclInput.checked ? 'exclude' : '')
  }

  if (isFeatureEnabled('storefront')) {
    void import('../store').then(({ LocalStore: StoreCtor }) => {
      localStore = new StoreCtor(host.editor)
    })
  }

  const openAiAt = (anchor: { x: number; y: number }) => {
    void import('./ai-assistant').then(({ openFloatingAiCard, closeFloatingAiCard }) => {
      closeAiFn = closeFloatingAiCard
      void openFloatingAiCard(
        { ui: host.ui, editor: host.editor, siteName: host.getCurrent()?.name || 'Likha Web Site', onChanged: host.changed },
        anchor,
      )
    })
  }

  return {
    hasSearch: isFeatureEnabled('siteSearch'),

    openPluginsTab(): void {
      if (!isFeatureEnabled('pluginMarketplace') || !localStore || !localSearch) return
      const storeRef = localStore
      const searchRef = localSearch
      void import('./plugins-panel').then(({ renderEditorPluginsPanel }) => {
        renderEditorPluginsPanel({
          ui: host.ui,
          getStore: () => storeRef,
          getSearch: () => searchRef,
          insert: host.insert,
          changed: host.changed,
        })
      })
    },

    syncSearchSelection(editable: boolean): void {
      if (!isFeatureEnabled('siteSearch')) return
      const selected = host.editor.getSelected()
      const selAttrs = selected?.getAttributes?.() ?? {}
      const tagsEl = document.getElementById('search-tags-input') as HTMLInputElement | null
      const targetEl = document.getElementById('search-target-input') as HTMLInputElement | null
      const exclEl = document.getElementById('search-exclude-check') as HTMLInputElement | null
      if (!tagsEl || !targetEl || !exclEl) return
      tagsEl.value = typeof selAttrs['data-likha-tags'] === 'string' ? selAttrs['data-likha-tags'] : ''
      targetEl.value = typeof selAttrs['data-likha-search-target'] === 'string' ? selAttrs['data-likha-search-target'] : ''
      exclEl.checked = selAttrs['data-likha-search'] === 'exclude'
      tagsEl.disabled = !editable
      targetEl.disabled = !editable
      exclEl.disabled = !editable
    },

    bindAiButton(): void {
      const aiButton = $('ai-assist')
      if (!isFeatureEnabled('aiAssistant') || !isPluginEnabled('ai-connector')) return
      aiButton.hidden = false
      host.ui.action(aiButton, () => {
        const rect = aiButton.getBoundingClientRect()
        openAiAt({ x: rect.left, y: rect.bottom })
      })
    },

    getContextMenuAiHandler(): ((anchor: { x: number; y: number }) => void) | undefined {
      if (!isFeatureEnabled('aiAssistant') || !isPluginEnabled('ai-connector')) return undefined
      return openAiAt
    },

    connectCloudFeatures(account: { id: string }): void {
      const collabEnabled = isFeatureEnabled('collaboration')
      const pubEnabled = isFeatureEnabled('directPublishing')
      if (host.store.kind !== 'cloud' || (!collabEnabled && !pubEnabled)) return

      $('collab-bar').hidden = false
      $('collab-share').hidden = !collabEnabled
      $('collab-chat').hidden = !collabEnabled
      $('collab-avatars').hidden = !collabEnabled
      $('publish-site').hidden = !pubEnabled

      if (collabEnabled) {
        void import('./collab-dialogs').then(({ openChatDialog, openShareDialog }) => {
          const dialogHost = { ui: host.ui, getProjectId: () => host.getCurrent().id, getCurrentUserId: () => account.id }
          $('collab-share').onclick = () => { void openShareDialog(dialogHost) }
          $('collab-chat').onclick = () => { void openChatDialog(dialogHost).then(fn => { liveChatAppend = fn }) }
        })
        void import('../collab-client').then(({ CollabClient: CollabCtor }) => {
          collab?.dispose()
          collab = new CollabCtor({
            projectId: host.getCurrent().id,
            currentUserId: account.id,
            avatarsContainer: $('collab-avatars'),
            cursorOverlay: $('collab-cursors'),
            onChat: msg => { liveChatAppend?.(msg) },
            onRevoked: () => {
              host.ui.notify('Your access to this site was revoked.', true)
              setTimeout(() => location.assign('/dashboard'), 1200)
            },
            onRevision: event => {
              const cur = host.getCurrent()
              if (event.updatedById === account.id || event.revision <= cur.revision) return
              if (host.isClean()) {
                void host.store.get(cur.id).then(fresh => {
                  if (fresh && host.isClean()) {
                    void host.openProject(fresh).then(() => host.ui.notify(`Synced revision ${fresh.revision} from ${event.updatedBy}.`))
                  }
                })
              } else {
                host.ui.notify(`${event.updatedBy} saved revision ${event.revision}. Export your backup or reload before saving to avoid a conflict.`, true)
              }
            },
          })
          collab.connect()
          const canvasArea = $('canvas')
          canvasArea.addEventListener('pointermove', event => {
            const rect = canvasArea.getBoundingClientRect()
            if (rect.width <= 0 || rect.height <= 0) return
            collab?.sendPresence({
              pageId: host.editor.Pages.getSelected()?.getId() || '',
              selectedId: host.editor.getSelected()?.getId() || '',
              cursor: { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height },
            })
          })
          host.editor.on('page:select component:selected', () => {
            collab?.sendPresence({
              pageId: host.editor.Pages.getSelected()?.getId() || '',
              selectedId: host.editor.getSelected()?.getId() || '',
            })
          })
        })
      }

      if (pubEnabled) {
        void import('./publish-dialog').then(({ openPublishDialog }) => {
          $('publish-site').onclick = () => {
            void openPublishDialog({
              ui: host.ui,
              editor: host.editor,
              getProjectId: () => host.getCurrent().id,
              getProjectName: () => host.getCurrent().name,
            })
          }
        })
      }
    },

    dispose(): void {
      closeAiFn?.()
      collab?.dispose()
    },
  }
}
