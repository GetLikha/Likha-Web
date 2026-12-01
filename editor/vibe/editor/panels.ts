/**
 * @fileoverview Left-sidebar panel renderers for the Likha Web visual editor:
 * Pages, Reusable Components, Global Design Tokens, CSS Plugins, Assets,
 * Local CMS collections, and Navigator layer search.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Asset, Component, Editor } from 'grapesjs'
import { findAssetUsage, formatAssetUsageSummary } from '../asset-manager'
import type { LocalCms } from '../cms'
import { deleteUserComponent, listUserComponents, renameComponent } from '../components-manager'
import type { CssPluginManager } from '../css-plugins'
import type { DesignTokenManager } from '../design-tokens'
import { duplicatePage, resolvePageFilename, updatePageSettings } from '../page-settings'
import { syncSharedLayout } from '../shared-layout'
import { $, downloadBlob, element } from '../shared/dom'
import type { DialogUi } from './dialog-helpers'

const MAX_LAYER_SEARCH_NODES = 10_000
const MAX_LAYER_SEARCH_RESULTS = 100

export interface EditorPanelsContext {
  ui: DialogUi
  getEditor: () => Editor | undefined
  getCms: () => LocalCms | undefined
  getTokens: () => DesignTokenManager | undefined
  getCssPlugins: () => CssPluginManager | undefined
  getSelectedCollectionId: () => string | undefined
  setSelectedCollectionId: (id: string | undefined) => void
  onSimpleModeRender: () => void
  changed: () => void
  insert: (content: string | Record<string, unknown>) => void
  closeMobilePanels: () => void
  updateSelection: () => void
  editCmsEntry: (collectionId: string, entryId?: string) => void
  applyCms: (next: ReturnType<LocalCms['get']>) => Promise<void>
}

export interface EditorPanels {
  renderPages: () => void
  renderComponents: () => void
  renderTokens: () => void
  renderCssPlugins: () => void
  renderAssets: () => void
  renderCms: () => void
  renderLayerSearch: () => void
}

/** Creates the sidebar panel renderer functions bound to the active editor state. */
export function createEditorPanels(ctx: EditorPanelsContext): EditorPanels {
  const { ui } = ctx

  const renderLayerSearch = (): void => {
    const editor = ctx.getEditor()
    if (!editor) return
    const query = $<HTMLInputElement>('layer-search').value.trim().toLowerCase()
    const results = $('layer-results')
    results.replaceChildren()
    results.hidden = !query
    $('layers').hidden = Boolean(query)
    if (!query) return
    let visited = 0
    let matched = 0
    const walk = (component: Component, path: string[]) => {
      if (++visited > MAX_LAYER_SEARCH_NODES) return
      const name = component.getName()
      const text = `${name} ${component.getId()} ${component.get('tagName')} ${component.get('content') || ''}`.toLowerCase()
      if (component.get('type') !== 'textnode' && text.includes(query)) {
        if (++matched <= MAX_LAYER_SEARCH_RESULTS) {
          const result = ui.button(name, () => {
            editor.select(component)
            ctx.closeMobilePanels()
          })
          result.className = 'layer-result'
          result.append(element('small', [...path, String(component.get('tagName') || 'element')].join(' / ')))
          results.append(result)
        }
      }
      component.components().forEach((child: Component) => {
        if (visited < MAX_LAYER_SEARCH_NODES) walk(child, [...path, name])
      })
    }
    const root = editor.getWrapper()
    if (root) walk(root, [])
    const message = !matched
      ? 'No matching elements on this page.'
      : matched > MAX_LAYER_SEARCH_RESULTS
        ? 'Showing the first 100 matching elements.'
        : `${matched} matching ${matched === 1 ? 'element' : 'elements'} on this page.`
    results.prepend(
      element('p', visited >= MAX_LAYER_SEARCH_NODES ? `${message} Search is limited to the first 10,000 elements.` : message, 'search-status'),
    )
  }

  const renderPages = (): void => {
    const editor = ctx.getEditor()
    if (!editor) return
    const pageSelect = $<HTMLSelectElement>('current-page')
    pageSelect.replaceChildren()
    editor.Pages.getAll().forEach(page => {
      const option = element('option', page.getName() || 'Untitled page')
      option.value = page.getId()
      option.selected = page === editor.Pages.getSelected()
      pageSelect.append(option)
    })
    renderLayerSearch()
    $('pages-list').replaceChildren()
    editor.Pages.getAll().forEach((page, index) => {
      const row = element('div', undefined, 'item-row')
      const title = ui.button(page.getName() || 'Untitled page', () => {
        editor.Pages.select(page)
        ctx.closeMobilePanels()
      })
      title.className = 'item-title'
      title.setAttribute('aria-pressed', String(page === editor.Pages.getSelected()))
      title.append(element('small', `${page.get('vibeCmsEntryId') ? 'CMS · ' : ''}${resolvePageFilename(page, index)}`))
      row.append(title, ui.button('Edit', () => {
        const body = ui.openDialog('Page settings')
        if (page.get('vibeCmsEntryId')) {
          body.append(
            element('p', 'This page is generated from a CMS entry. Edit the source entry to change its title, content, or draft status.'),
            ui.button('Edit CMS entry', () => ctx.editCmsEntry(String(page.get('vibeCmsCollectionId')), String(page.get('vibeCmsEntryId')))),
          )
          return
        }
        const isFirst = index === 0
        const nameField = ui.field('Page name', page.getName())
        const slugField = ui.field('URL slug (optional, e.g. about-us)', String(page.get('slug') || ''))
        slugField.input.maxLength = 64
        slugField.input.disabled = isFirst
        const seoField = ui.field('Search title (SEO)', String(page.get('seoTitle') || page.getName()))
        const descLabel = element('label', 'Meta description (SEO)')
        const descInput = element('textarea')
        descInput.rows = 3
        descInput.maxLength = 320
        descInput.value = String(page.get('seoDescription') || '')
        descLabel.append(descInput)
        const noindexLabel = element('label', undefined, 'dialog-checkbox')
        const noindexInput = element('input')
        noindexInput.type = 'checkbox'
        noindexInput.checked = Boolean(page.get('seoNoindex'))
        noindexLabel.append(noindexInput, document.createTextNode('Hide from search engines (noindex)'))
        const notFoundLabel = element('label', undefined, 'dialog-checkbox')
        const notFoundInput = element('input')
        notFoundInput.type = 'checkbox'
        notFoundInput.checked = Boolean(page.get('is404'))
        notFoundLabel.append(notFoundInput, document.createTextNode('Use as custom 404 page (exports as 404.html)'))
        notFoundLabel.hidden = isFirst
        notFoundInput.onchange = () => { slugField.input.disabled = isFirst || notFoundInput.checked }
        slugField.input.disabled = isFirst || notFoundInput.checked
        body.append(
          nameField.wrapper,
          slugField.wrapper,
          ...(isFirst ? [element('p', 'The first page always exports as index.html.')] : []),
          seoField.wrapper,
          descLabel,
          noindexLabel,
          notFoundLabel,
          ui.button('Save settings', () => {
            updatePageSettings(editor, page, {
              name: nameField.input.value,
              slug: slugField.input.value,
              seoTitle: seoField.input.value,
              seoDescription: descInput.value,
              seoNoindex: noindexInput.checked,
              is404: notFoundInput.checked,
            })
            ctx.changed()
            renderPages()
            ui.closeDialog()
          }, true),
        )
        const extraActions = element('div', undefined, 'dialog-actions')
        extraActions.append(ui.button('Duplicate page', () => {
          const copy = duplicatePage(editor, page)
          syncSharedLayout(editor)
          editor.Pages.select(copy)
          ctx.changed()
          renderPages()
          ui.closeDialog()
        }))
        if (editor.Pages.getAll().length > 1) {
          extraActions.append(ui.button('Delete page', () => ui.confirmAction(
            'Delete page?',
            'This removes the page from the project. Earlier saved revisions are available in History.',
            () => {
              editor.Pages.remove(page)
              ctx.changed()
              renderPages()
            },
          )))
        }
        body.append(extraActions)
      }))
      $('pages-list').append(row)
    })
  }

  const renderComponents = (): void => {
    const editor = ctx.getEditor()
    if (!editor) return
    const list = $('components-list')
    list.replaceChildren()
    const items = listUserComponents(editor)
    if (!items.length) {
      list.append(element('p', 'Select a section, then create a reusable component. Changes sync across every instance.', 'panel-heading'))
      return
    }
    items.forEach(item => {
      const card = element('div', undefined, 'component-card')
      card.append(
        element('strong', item.name),
        element('small', `${item.instanceCount} ${item.instanceCount === 1 ? 'instance' : 'instances'} across site`),
      )
      const actions = element('div', undefined, 'component-actions')
      actions.append(
        ui.button('Insert', () => {
          const instance = editor.Components.addSymbol(item.symbol)
          if (!instance) return
          editor.getWrapper()?.append(instance)
          editor.select(instance)
          ctx.changed()
          renderComponents()
          ctx.closeMobilePanels()
        }),
        ui.button('Rename', () => ui.askName('Rename component', item.name, name => {
          renameComponent(item.symbol, name)
          ctx.changed()
          renderComponents()
        })),
        ui.button('Delete', () => ui.confirmAction(
          'Delete component definition?',
          item.instanceCount > 0
            ? `“${item.name}” has ${item.instanceCount} instance(s). Existing content stays on your pages, unlinked.`
            : `Remove “${item.name}” from reusable components?`,
          () => {
            deleteUserComponent(editor, item.symbol)
            ctx.changed()
            renderComponents()
            ctx.updateSelection()
          },
        )),
      )
      card.append(actions)
      list.append(card)
    })
  }

  const renderTokens = (): void => {
    const editor = ctx.getEditor()
    const tokens = ctx.getTokens()
    const list = document.getElementById('tokens-list')
    if (!list || !tokens || !editor) return
    list.replaceChildren()
    tokens.list().forEach(token => {
      const row = element('div', undefined, 'token-row')
      const meta = element('div', undefined, 'token-meta')
      meta.append(element('strong', token.label), element('code', `var(${token.name})`))
      const del = ui.button('×', () => {
        tokens.remove(token.name)
        ctx.changed()
        renderTokens()
      })
      del.setAttribute('aria-label', `Delete ${token.label}`)
      del.style.minHeight = '28px'
      del.style.padding = '2px 8px'
      const valRow = element('div', undefined, 'token-value-row')
      const textInput = element('input')
      textInput.type = 'text'
      textInput.value = token.value
      textInput.maxLength = 160
      textInput.setAttribute('aria-label', `${token.label} value`)
      if (token.kind === 'color') {
        const picker = element('input')
        picker.type = 'color'
        picker.value = /^#[0-9a-f]{6}$/i.test(token.value) ? token.value : '#0038a8'
        picker.setAttribute('aria-label', `${token.label} color picker`)
        picker.oninput = () => {
          textInput.value = picker.value
          tokens.upsert({ ...token, value: picker.value })
          ctx.changed()
        }
        valRow.append(picker)
      }
      textInput.onchange = () => {
        try {
          tokens.upsert({ ...token, value: textInput.value })
          ctx.changed()
          renderTokens()
        } catch (error) {
          ui.report(error)
          textInput.value = token.value
        }
      }
      const applyBtn = ui.button('Apply', () => {
        const selected = editor.getSelected()
        if (!selected) {
          ui.notify('Select an element on the canvas first.')
          return
        }
        const prop = token.kind === 'color'
          ? 'background-color'
          : token.kind === 'font'
            ? 'font-family'
            : token.name.includes('radius')
              ? 'border-radius'
              : 'padding'
        selected.addStyle({ [prop]: `var(${token.name})` })
        ctx.changed()
        ui.notify(`Applied var(${token.name}) to ${prop}.`)
      })
      valRow.append(textInput, applyBtn)
      row.append(meta, del, valRow)
      list.append(row)
    })
    ctx.onSimpleModeRender()
  }

  const renderCssPlugins = (): void => {
    const cssPlugins = ctx.getCssPlugins()
    const list = document.getElementById('plugins-list')
    if (!list || !cssPlugins) return
    list.replaceChildren()
    const installed = cssPlugins.list()
    if (!installed.length) {
      list.append(element('p', 'No CSS plugins installed yet. Browse curated packs or import a .css / .likha-plugin.json file.', 'panel-heading'))
      return
    }
    installed.forEach(plugin => {
      const row = element('div', undefined, 'component-card')
      row.append(
        element('strong', plugin.name),
        element('small', `${plugin.enabled ? 'Enabled' : 'Disabled'}${plugin.blocks.length ? ` · ${plugin.blocks.length} block(s)` : ''}`),
      )
      const actions = element('div', undefined, 'component-actions')
      actions.append(
        ui.button(plugin.enabled ? 'Disable' : 'Enable', () => {
          cssPlugins.toggle(plugin.id)
          ctx.changed()
          renderCssPlugins()
        }),
        ui.button('Export', () => {
          downloadBlob(`${plugin.id}.likha-plugin.json`, JSON.stringify(plugin, null, 2), 'application/json')
        }),
        ui.button('Remove', () => {
          cssPlugins.remove(plugin.id)
          ctx.changed()
          renderCssPlugins()
        }),
      )
      row.append(actions)
      list.append(row)
    })
  }

  const renderAssets = (): void => {
    const editor = ctx.getEditor()
    if (!editor) return
    const list = $('assets-list')
    list.replaceChildren()
    const assets = editor.Assets.getAll()
    if (!assets.length) {
      list.append(element('p', 'No images in this project yet. Upload files or add an HTTPS image URL.', 'panel-heading'))
      return
    }
    assets.forEach((asset: Asset, index: number) => {
      const src = asset.getSrc()
      const name = String(asset.get('name') || `Image ${index + 1}`)
      const usage = findAssetUsage(editor, src)
      const card = element('div', undefined, 'asset-card')
      const img = element('img')
      img.src = src
      img.alt = ''
      const meta = element('div', undefined, 'asset-meta')
      meta.append(element('strong', name), element('small', formatAssetUsageSummary(usage)))
      const actions = element('div', undefined, 'asset-actions')
      const selectedIsImage = Boolean(editor.getSelected()?.is('image'))
      actions.append(
        ui.button(selectedIsImage ? 'Replace' : 'Insert', () => {
          const selected = editor.getSelected()
          if (selected?.is('image')) selected.set('src', src)
          else ctx.insert({ type: 'image', src, attributes: { alt: name } })
          ctx.changed()
          renderAssets()
          ctx.closeMobilePanels()
        }),
        ui.button('Delete', () => {
          const currentUsage = findAssetUsage(editor, src)
          const removeNow = () => {
            editor.Assets.remove(asset)
            ctx.changed()
            renderAssets()
          }
          if (currentUsage.count > 0) {
            ui.confirmAction(
              'Image is in use',
              `“${name}” is referenced in ${formatAssetUsageSummary(currentUsage).toLowerCase()}. Removing it from the library will not erase existing tags, but you may lose quick reuse. Remove it anyway?`,
              removeNow,
            )
          } else {
            removeNow()
          }
        }),
      )
      card.append(img, meta, actions)
      list.append(card)
    })
  }

  const renderCms = (): void => {
    const cms = ctx.getCms()
    if (!cms) return
    const panel = $('cms-panel')
    panel.replaceChildren()
    const data = cms.get()
    if (!data.collections.length) {
      panel.append(element('p', 'Create a collection for articles, projects, or news. Each entry has a title, URL slug, summary, body and optional image.', 'panel-heading'))
      return
    }
    const selected = data.collections.find(collection => collection.id === ctx.getSelectedCollectionId()) || data.collections[0]
    ctx.setSelectedCollectionId(selected.id)
    const label = element('label', 'Collection', 'cms-collection-select')
    const select = element('select')
    data.collections.forEach(collection => {
      const option = element('option', collection.name)
      option.value = collection.id
      option.selected = collection.id === selected.id
      select.append(option)
    })
    select.onchange = () => {
      ctx.setSelectedCollectionId(select.value)
      renderCms()
    }
    label.append(select)
    panel.append(label)
    const actions = element('div', undefined, 'cms-actions')
    actions.append(
      ui.button('Add entry', () => ctx.editCmsEntry(selected.id)),
      ui.button('Insert collection list', () => {
        cms.insertCollection(selected.id)
        ctx.closeMobilePanels()
      }),
      ui.button('Collection settings', () => {
        const body = ui.openDialog('Collection settings')
        body.append(element('p', 'Collection fields: title, slug, summary, body, image, and draft status. CMS changes create a project checkpoint and reset canvas undo; use Recovery history to restore content.'))
        body.append(
          ui.button('Rename collection', () => ui.askName('Rename collection', selected.name, async name => {
            const next = cms.get()
            next.collections.find(collection => collection.id === selected.id)!.name = name
            await ctx.applyCms(next)
          })),
          ui.button('Delete collection', () => ui.confirmAction(
            'Delete collection?',
            'This removes its entries and generated detail pages. Existing collection lists show a missing-collection message. The previous saved project remains in Recovery history.',
            async () => {
              const next = cms.get()
              next.collections = next.collections.filter(collection => collection.id !== selected.id)
              await ctx.applyCms(next)
            },
          )),
        )
      }),
    )
    panel.append(actions)
    const summary = element(
      'p',
      `${selected.entries.filter(entry => entry.published).length} included in site · ${selected.entries.filter(entry => !entry.published).length} drafts`,
      'cms-summary',
    )
    panel.append(summary)
    for (const entry of selected.entries) {
      const row = element('div', undefined, 'item-row')
      const open = ui.button(entry.title, () => ctx.editCmsEntry(selected.id, entry.id))
      open.className = 'item-title'
      open.append(element('small', `${entry.published ? 'Included in site' : 'Draft'} · ${entry.slug}`))
      row.append(open)
      panel.append(row)
    }
    panel.append(element('p', 'Entries included in the site generate static detail pages. This does not deploy a live website. Drafts remain in your editable project backup.', 'panel-heading'))
  }

  return {
    renderPages,
    renderComponents,
    renderTokens,
    renderCssPlugins,
    renderAssets,
    renderCms,
    renderLayerSearch,
  }
}
