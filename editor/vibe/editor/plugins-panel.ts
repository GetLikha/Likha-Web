/**
 * @fileoverview Unified Editor "Plugins" sidebar panel (`data-pane="plugins"`).
 *
 * Houses per-site configuration panels for all currently installed & enabled
 * site-feature plugins (such as Client-Side Site Search and Zero-Backend
 * Storefront) under one scalable left-rail tab. Global plugin installation,
 * updates, GitHub version history, and uninstall remain on `/plugins`.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import { isPluginEnabled } from '../plugin-host'
import type { LocalSearch } from '../search'
import type { LocalStore } from '../store'
import { M2_SITE_BLOCKS } from '../site-blocks'
import { element } from '../shared/dom'
import { createPluginIconBadge } from '../ui/plugin-icons'
import type { DialogUi } from './dialog-helpers'
import { renderStorePanel } from './store-panel'

export interface EditorPluginsPanelContext {
  ui: DialogUi
  getStore: () => LocalStore | undefined
  getSearch: () => LocalSearch | undefined
  insert: (content: string) => void
  changed: () => void
}

function renderSearchConfigSection(ctx: EditorPluginsPanelContext): HTMLElement {
  const section = element('details', undefined, 'editor-plugin-accordion')
  section.open = true
  const summary = element('summary')
  summary.append(createPluginIconBadge('search-connector', 'sm'), element('span', 'Client-Side Site Search'))
  section.append(summary)

  const body = element('div', undefined, 'editor-plugin-body')
  const search = ctx.getSearch()
  if (!search) return section

  const cfg = search.get()
  const insertBtn = element('button', 'Insert Site Search Bar', 'primary')
  insertBtn.type = 'button'
  insertBtn.onclick = () => {
    const block = M2_SITE_BLOCKS.find(b => b.id === 'site-search-bar')
    if (block) {
      ctx.insert(block.content)
      ctx.ui.notify('Inserted Site Search Bar onto the page.')
    }
  }
  body.append(insertBtn)

  const form = element('form', undefined, 'store-settings-form')
  const enabledCheck = element('input'); enabledCheck.type = 'checkbox'; enabledCheck.checked = cfg.enabled
  const inlineCheck = element('input'); inlineCheck.type = 'checkbox'; inlineCheck.checked = cfg.includeInlineHashtags
  const placeholderIn = element('input'); placeholderIn.type = 'text'; placeholderIn.maxLength = 120; placeholderIn.value = cfg.placeholder
  const maxIn = element('input'); maxIn.type = 'number'; maxIn.min = '1'; maxIn.max = '50'; maxIn.value = String(cfg.maxResults)

  const checkRow = (input: HTMLInputElement, label: string) => {
    const l = element('label', undefined, 'store-check-label')
    l.append(input, element('span', label))
    return l
  }
  const field = (label: string, input: HTMLElement) => {
    const l = element('label', label); l.append(input); return l
  }

  const saveBtn = element('button', 'Save search settings')
  saveBtn.type = 'submit'
  form.onsubmit = ev => {
    ev.preventDefault()
    try {
      search.apply({
        version: 1,
        enabled: enabledCheck.checked,
        placeholder: placeholderIn.value.trim() || 'Search pages, products, #tags…',
        includeInlineHashtags: inlineCheck.checked,
        maxResults: Math.max(1, Math.min(50, parseInt(maxIn.value, 10) || 12)),
      })
      ctx.changed()
      ctx.ui.notify('Site search settings saved for this site.')
    } catch (err) {
      ctx.ui.notify(err instanceof Error ? err.message : 'Unable to save search settings.', true)
    }
  }

  form.append(
    checkRow(enabledCheck, 'Always emit assets/search-index.json on export'),
    checkRow(inlineCheck, 'Auto-index inline #hashtags in text'),
    field('Search input placeholder', placeholderIn),
    field('Max results per query (1–50)', maxIn),
    saveBtn,
  )
  body.append(form)
  section.append(body)
  return section
}

/** Renders all installed & enabled site-feature plugin panels inside `#editor-plugins-panel`. */
export function renderEditorPluginsPanel(ctx: EditorPluginsPanelContext): void {
  const host = document.getElementById('editor-plugins-panel')
  if (!host) return
  host.replaceChildren()

  const searchEnabled = isPluginEnabled('search-connector')
  const storeEnabled = isPluginEnabled('store-connector')

  if (!searchEnabled && !storeEnabled) {
    const empty = element('div', undefined, 'editor-plugins-empty')
    empty.append(
      element('p', 'No site-feature plugins are installed and enabled yet. Install Client-Side Site Search or Zero-Backend Storefront from the Plugins Marketplace to configure them here.'),
    )
    const link = element('a', 'Open Plugins Marketplace →', 'primary')
    link.href = '/plugins'
    empty.append(link)
    host.append(empty)
    return
  }

  if (searchEnabled) {
    host.append(renderSearchConfigSection(ctx))
  }

  if (storeEnabled) {
    const storeSection = element('details', undefined, 'editor-plugin-accordion')
    storeSection.open = true
    const storeSummary = element('summary')
    storeSummary.append(createPluginIconBadge('store-connector', 'sm'), element('span', 'Zero-Backend Storefront & Menu'))
    storeSection.append(storeSummary)
    const storeContainer = element('div', undefined, 'editor-plugin-body')
    storeSection.append(storeContainer)
    host.append(storeSection)
    renderStorePanel({
      ui: ctx.ui,
      getStore: ctx.getStore,
      insert: ctx.insert,
      changed: ctx.changed,
      container: storeContainer,
    })
  }

  const manageLink = element('a', 'Manage & install plugins on /plugins ↗', 'editor-home-link')
  manageLink.href = '/plugins'
  host.append(manageLink)
}
