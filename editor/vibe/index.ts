/**
 * @fileoverview Main browser entrypoint for the Likha Web visual editor (`/editor`).
 *
 * Orchestrates workspace startup, autosave/version-history coordination,
 * responsive canvas fitting, mode switching (Simple / Guided / Advanced),
 * preview sandboxing, and delegates panel rendering, modal dialogs, GrapesJS
 * configuration, and command palette wiring to focused modules under `./editor/`.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import './styles.scss'
import './ui/workspace.scss'
import './ui/command-palette.scss'
import './ui/context-menu.scss'
import './ui/simple-mode.scss'
import './ui/motion.scss'
import './ui/onboarding-tour.scss'
import './ui/collab.scss'

import type { Asset, Block, Component, CssRule, Editor, ProjectData } from 'grapesjs'
import { applyTheme, setTheme } from './ui/theme'
import {
  animateViewportSwitch,
  applyMotionPreference,
  captureViewportSnapshot,
  installPageTransitions,
  readMotionPreference,
  RectSnapshot,
  setMotionPreference,
  triggerMotionClass,
} from './ui/motion'
import { createOnboardingTour, shouldAutoStartTour } from './ui/onboarding-tour'
import { installIcons } from './ui/icons'
import { bindInspectorTabs, bindPropertySearch, bindRailKeyboard, configureInspector } from './ui/inspector'
import { attachContextMenuAndShortcuts, wrapInContainer } from './ui/context-menu'
import { syncStatePreview } from './ui/state-preview'
import { applyRailLabelsForMode, createSimpleModeController, EditorMode, parseEditorMode, readSavedMode, saveEditorMode } from './ui/simple-mode'
import { BreakpointManager, renderDeviceSelect } from './breakpoints'
import { resolvePageFilename } from './page-settings'
import { DesignTokenManager } from './design-tokens'
import { detachComponentInstance, isDetachableInstance } from './components-manager'
import { getElementInteraction, htmlUsesInteractiveRuntime, setElementInteraction, syncInteractionsCanvasCss } from './interactions'
import { CustomCssManager } from './custom-css'
import { CssPluginManager, parseCssPluginFile } from './css-plugins'
import { buildSiteArchive, renderPage } from './site-export'
import { LocalCms } from './cms'
import { LocalSearch } from './search'
import { LocalStore } from './store'
import { renderEditorPluginsPanel } from './editor/plugins-panel'
import type { CmsCollection } from './cms-data'
import { ensureSharedLayout, selectShared, syncSharedLayout } from './shared-layout'
import { baseCss, createTemplate, initialProject, isTemplateId, templateCatalog } from './templates'
import type { ProjectRecord, ProjectRepository } from './project-store'
import { currentAccount, openRepository } from './platform-client'
import { CollabChatMessage, CollabClient } from './collab-client'
import { openChatDialog, openShareDialog } from './editor/collab-dialogs'
import { openPublishDialog } from './editor/publish-dialog'
import { closeFloatingAiCard, openFloatingAiCard } from './editor/ai-assistant'
import { isPluginEnabled } from './plugin-host'
import { uploadImageAssets } from './asset-manager'
import { MAX_PROJECT_BYTES, parseProject, serializeProject, validateProject } from './project-format'
import { $, downloadBlob, element } from './shared/dom'
import { createDialogUi } from './editor/dialog-helpers'
import { attachRuntimeAttributeGuard, createGrapesEditor } from './editor/editor-config'
import { createEditorDialogs, EditorDialogs } from './editor/dialogs'
import { createEditorPanels, EditorPanels } from './editor/panels'
import { bindEditorPalette } from './editor/palette-commands'

const LOCAL_AUTOSAVE_MS = 1_000
const CLOUD_AUTOSAVE_MS = 30_000
const MAX_PLUGIN_FILE_BYTES = 128 * 1024
const PANEL_MIN_WIDTH = { left: 220, right: 240 } as const
const PANEL_MAX_WIDTH = 420

const ui = createDialogUi()
const preview = $<HTMLDialogElement>('preview-dialog')

let store: ProjectRepository
let editor: Editor
let cms: LocalCms
let localSearch: LocalSearch
let localStore: LocalStore
let breakpoints: BreakpointManager
let tokens: DesignTokenManager
let customCss: CustomCssManager
let cssPlugins: CssPluginManager
let selectedCollectionId: string | undefined
let current: ProjectRecord
let generation = 0
let savedGeneration = 0
let loading = false
let pendingSave: Promise<void> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined
let previewToken: string | undefined
let fitFrame: number | undefined
let selectionFrame: number | undefined
let pendingViewportRect: RectSnapshot | null = null
let propertySearch: ReturnType<typeof bindPropertySearch> | undefined
let simpleMode: ReturnType<typeof createSimpleModeController> | undefined
let onboardingTour: ReturnType<typeof createOnboardingTour> | undefined
let collab: CollabClient | undefined
let liveChatAppend: ((msg: CollabChatMessage) => void) | undefined
let dialogs: EditorDialogs
let panels: EditorPanels

function status(text: string): void {
  $('save-status').textContent = text
}

function exportProject(): void {
  downloadBlob(
    `${current.name.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80)}.likha.json`,
    serializeProject(current.name, editor.getProjectData()),
    'application/json',
  )
}

function snapshot(): ProjectData {
  const data = editor.getProjectData()
  validateProject(data)
  if (new Blob([JSON.stringify(data)]).size > MAX_PROJECT_BYTES) {
    throw new Error('Project exceeds the 8 MiB local limit. Export your edits and reduce image sizes.')
  }
  return data
}

async function save(): Promise<void> {
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (pendingSave) {
    await pendingSave
    if (generation === savedGeneration) return
    return save()
  }
  if (generation === savedGeneration) return
  status('Saving…')
  const atGeneration = generation
  pendingSave = (async () => {
    const saved = await store.save({ ...current, data: snapshot() }, current.revision)
    current = saved
    savedGeneration = atGeneration
    status(generation === savedGeneration ? store.savedLabel : 'Unsaved changes')
  })()
  try {
    await pendingSave
  } catch (error) {
    status('Not saved · export a backup')
    throw error
  } finally {
    pendingSave = undefined
  }
}

function scheduleSelectionUpdate(): void {
  if (selectionFrame !== undefined) return
  selectionFrame = requestAnimationFrame(() => {
    selectionFrame = undefined
    updateSelection()
  })
}

function changed(): void {
  if (loading) return
  generation++
  status('Unsaved changes')
  if (store.kind === 'local') {
    clearTimeout(saveTimer)
    saveTimer = undefined
  }
  if (!saveTimer) {
    saveTimer = setTimeout(
      () => { save().catch(ui.report) },
      store.kind === 'cloud' ? CLOUD_AUTOSAVE_MS : LOCAL_AUTOSAVE_MS,
    )
  }
  scheduleSelectionUpdate()
}

async function openProject(project: ProjectRecord): Promise<void> {
  if (current) await save()
  validateProject(project.data)
  const previousData = current ? editor.getProjectData() : undefined
  let layoutChanged: boolean
  loading = true
  try {
    const projectData = structuredClone(project.data)
    if (typeof projectData.styles === 'string') projectData.styles = editor.Parser.parseCss(projectData.styles)
    editor.loadProjectData(projectData)
    // Repair legacy rules saved with @media (max-width: 0px) from the old desktop widthMedia: '0px' config.
    editor.Css.getAll().forEach((rule: CssRule) => {
      if (/max-width:\s*0(?:px)?/i.test(String(rule.get('mediaText') || ''))) {
        rule.set({ mediaText: '', atRuleType: '' })
      }
    })
    layoutChanged = ensureSharedLayout(editor)
    current = project
    $('rename').textContent = project.name
    generation = savedGeneration = 0
    editor.UndoManager.clear()
    editor.clearDirtyCount()
    status(store.savedLabel)
    renderDeviceSelect($<HTMLSelectElement>('device'), editor)
    panels.renderPages()
    panels.renderComponents()
    panels.renderAssets()
    panels.renderCms()
    panels.renderTokens()
    panels.renderCssPlugins()
    updateSelection()
    ui.closeDialog()
    document.title = `${project.name} · Likha Web`
  } catch (error) {
    if (previousData) editor.loadProjectData(previousData)
    throw error
  } finally {
    loading = false
  }
  if (layoutChanged) changed()
}

async function createProject(name: string, template: boolean, data?: ProjectData): Promise<void> {
  await save()
  const project = await store.save(
    { id: crypto.randomUUID(), name, data: data ?? initialProject(template, editor.Parser.parseCss(baseCss)), revision: 0, updatedAt: '' },
    0,
  )
  await openProject(project)
}

async function showProjects(): Promise<void> {
  await save()
  const records = (await store.list()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const body = ui.openDialog('Your websites')
  body.append(element(
    'p',
    store.kind === 'local'
      ? 'Stored on this device, in this browser. Export project files to keep independent backups or move to another device.'
      : 'Saved privately to your account. Download editable backups for independent safekeeping.',
  ))
  const actions = element('div', undefined, 'dialog-actions')
  actions.append(
    ui.button('Open site dashboard', () => { location.assign('/dashboard') }),
    ui.button('New website', () => {
      const content = ui.openDialog('Create a website')
      content.append(
        element('p', 'Start from a responsive studio template or a simple blank page.'),
        ui.button('Studio template', () => ui.askName('Name your website', 'My studio', name => createProject(name, true)), true),
        ui.button('Blank website', () => ui.askName('Name your website', 'Untitled website', name => createProject(name, false))),
      )
    }, true),
    ui.button('Import project', () => $<HTMLInputElement>('import-file').click()),
  )
  body.append(actions)
  for (const record of records) {
    const row = element('article', undefined, 'project-row')
    row.append(
      element('h3', record.name),
      element('small', `Saved ${new Date(record.updatedAt).toLocaleString()} · revision ${record.revision}`),
    )
    const controls = element('div', undefined, 'dialog-actions')
    controls.append(
      ui.button('Open', async () => {
        const latest = await store.get(record.id)
        if (!latest) throw new Error('This project was removed in another tab.')
        await openProject(latest)
      }),
      ui.button('Duplicate', async () => {
        const latest = await store.get(record.id)
        if (!latest) throw new Error('This site was removed.')
        await createProject(`${latest.name.slice(0, 110)} copy`, false, latest.data)
      }),
      ui.button('Delete', () => ui.confirmAction(
        'Delete website?',
        `Permanently delete “${record.name}” and its local recovery history? Export a project backup first.`,
        async () => {
          await store.remove(record.id, record.revision)
          if (record.id === current.id) {
            const remaining = await store.list()
            if (remaining.length) {
              const next = await store.get(remaining[0].id)
              if (next) await openProject(next)
            } else {
              await createProject('Untitled website', false)
            }
          }
          await showProjects()
        },
      )),
    )
    row.append(controls)
    body.append(row)
  }
}

function insert(content: string | Record<string, unknown>): void {
  const selected = editor.getSelected()
  const parent = selected && editor.Components.canMove(selected, content).result ? selected : editor.getWrapper()!
  const footer = parent === editor.getWrapper()
    ? parent.components().find((component: Component) => editor.Components.getSymbolInfo(component).main?.get('vibeSharedRole') === 'footer')
    : undefined
  const added = parent.append(content, footer ? { at: footer.index() } : {})
  if (added[0]) editor.select(added[0])
}

function closeMobilePanels(): void {
  if (matchMedia('(max-width:760px)').matches) {
    togglePanel('left', false)
    togglePanel('right', false)
  }
}

/**
 * Re-centers and fits the GrapesJS canvas viewport cleanly after panel toggles,
 * device switches, or window resizes. Uses a double-rAF pass because CSS grid
 * transitions settle on the frame after the class toggle.
 */
function fitCanvas(onSettled?: () => void): void {
  if (!editor) return
  const runFit = () => {
    const zoom = $<HTMLSelectElement>('zoom').value
    editor.refresh()
    editor.Canvas.setCoords(0, 0)
    editor.Canvas.fitViewport({
      ignoreHeight: true,
      gap: 16,
      zoom: value => zoom === 'fit' ? Math.min(100, Math.max(10, value)) : Number(zoom),
    })
  }
  runFit()
  if (fitFrame) cancelAnimationFrame(fitFrame)
  fitFrame = requestAnimationFrame(() => {
    fitFrame = requestAnimationFrame(() => {
      fitFrame = undefined
      runFit()
      onSettled?.()
    })
  })
}

function togglePanel(side: 'left' | 'right', open?: boolean): void {
  const wasClosed = document.body.classList.contains(`${side}-closed`)
  const isOpen = open ?? wasClosed
  if (isOpen && matchMedia('(max-width:760px)').matches) {
    const other = side === 'left' ? 'right' : 'left'
    document.body.classList.add(`${other}-closed`)
    $(`toggle-${other}`).setAttribute('aria-expanded', 'false')
  }
  document.body.classList.toggle(`${side}-closed`, !isOpen)
  $(`toggle-${side}`).setAttribute('aria-expanded', String(isOpen))
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(btn => {
    btn.setAttribute('aria-expanded', String(btn.getAttribute('aria-pressed') === 'true' && !document.body.classList.contains('left-closed')))
  })
  if (isOpen && wasClosed) {
    triggerMotionClass($(side === 'left' ? 'left-panel' : 'right-panel'), 'likha-panel-enter', 260)
  }
  if (editor) {
    editor.refresh()
    fitCanvas()
  }
}

function updateSelection(): void {
  const selected = editor.getSelected()
  const editable = !!selected && selected !== editor.getWrapper()
  $('selection-name').textContent = selected?.getName() || 'No selection'
  $('selection-tag').textContent = selected ? String(selected.get('tagName') || 'body') : 'Element'
  $('inspector-empty').hidden = Boolean(selected)
  $('inspector-content').hidden = !selected
  const device = editor.Devices.getSelected()
  const activeState = editor.Selectors.getState()
  $<HTMLSelectElement>('selector-state').value = activeState || ''
  const baseLabel = parseFloat(device?.get('widthMedia') || '0') > 0 ? `Overrides ≤ ${device!.get('widthMedia')}` : 'Base styles'
  $('inspector-breakpoint').textContent = activeState ? `${baseLabel} · :${activeState}` : baseLabel
  syncStatePreview(editor)
  propertySearch?.refresh()
  $('selection-help').textContent = editor.Pages.getSelected()?.get('vibeCmsEntryId')
    ? 'CMS detail page. Edit its content in CMS; the header and footer remain shared.'
    : selected
      ? 'Edit styles below. Right-click elements for quick actions. Double-click text to write.'
      : 'Click the canvas or choose a layer.'
  $<HTMLButtonElement>('duplicate').disabled = !editable || selected?.get('copyable') === false
  $<HTMLButtonElement>('wrap-container').disabled = !editable || selected?.get('draggable') === false || selected?.get('removable') === false
  $<HTMLButtonElement>('detach-component').disabled = !isDetachableInstance(editor, selected)
  $<HTMLButtonElement>('delete').disabled = !editable || selected?.get('removable') === false
  const inter = getElementInteraction(selected)
  $<HTMLSelectElement>('interaction-hover').value = inter.hover
  $<HTMLSelectElement>('interaction-entrance').value = inter.entrance
  $<HTMLSelectElement>('interaction-motion').value = inter.motion
  $<HTMLSelectElement>('interaction-speed').value = inter.speed
  ;['interaction-hover', 'interaction-entrance', 'interaction-motion', 'interaction-speed'].forEach(id => {
    $<HTMLSelectElement>(id).disabled = !editable
  })
  const selAttrs = selected?.getAttributes?.() ?? {}
  const tagsEl = document.getElementById('search-tags-input') as HTMLInputElement | null
  const targetEl = document.getElementById('search-target-input') as HTMLInputElement | null
  const exclEl = document.getElementById('search-exclude-check') as HTMLInputElement | null
  if (tagsEl && targetEl && exclEl) {
    tagsEl.value = typeof selAttrs['data-likha-tags'] === 'string' ? selAttrs['data-likha-tags'] : ''
    targetEl.value = typeof selAttrs['data-likha-search-target'] === 'string' ? selAttrs['data-likha-search-target'] : ''
    exclEl.checked = selAttrs['data-likha-search'] === 'exclude'
    tagsEl.disabled = !editable
    targetEl.disabled = !editable
    exclEl.disabled = !editable
  }
  ;['move-up', 'move-down'].forEach(id => {
    $<HTMLButtonElement>(id).disabled = !editable || selected?.get('draggable') === false
  })
  $<HTMLButtonElement>('create-component').disabled = !editable || !!(selected && editor.Components.getSymbolInfo(selected).isSymbol)
  $<HTMLButtonElement>('undo').disabled = !editor.UndoManager.hasUndo()
  $<HTMLButtonElement>('redo').disabled = !editor.UndoManager.hasRedo()
  $('breadcrumbs').replaceChildren()
  const ancestors: Component[] = []
  for (let component = selected; component; component = component.parent()) ancestors.unshift(component)
  ancestors.forEach(component => $('breadcrumbs').append(ui.button(component.getName(), () => editor.select(component))))
}

function showTab(tab: string): void {
  document.querySelectorAll<HTMLElement>('[data-pane]').forEach(pane => { pane.hidden = pane.dataset.pane !== tab })
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.tab === tab)))
  const names: Record<string, string> = {
    blocks: 'Add elements',
    pages: 'Pages',
    layers: 'Navigator',
    components: 'Components',
    assets: 'Assets',
    cms: 'Content collections',
    plugins: 'Site plugins',
    site: 'Site settings',
  }
  $('panel-title').textContent = names[tab] || 'Design tools'
  togglePanel('left', true)
  if (tab === 'layers') panels.renderLayerSearch()
  if (tab === 'pages') panels.renderPages()
  if (tab === 'components') panels.renderComponents()
  if (tab === 'assets') panels.renderAssets()
  if (tab === 'cms') panels.renderCms()
  if (tab === 'plugins') renderEditorPluginsPanel({ ui, getStore: () => localStore, getSearch: () => localSearch, insert, changed })
  if (tab === 'site') {
    panels.renderTokens()
    panels.renderCssPlugins()
  }
}

function renderPreview(index: number): void {
  const frame = preview.querySelector('iframe')!
  const paths = editor.Pages.getAll().map((page, at) => resolvePageFilename(page, at))
  const html = renderPage(editor, index, current.name)
  const needsMotion = htmlUsesInteractiveRuntime(html)
  const scriptSrc = needsMotion ? `${location.origin}/vibe-preview.js ${location.origin}/likha-motion.js` : `${location.origin}/vibe-preview.js`
  const csp = `default-src 'none'; script-src ${scriptSrc}; style-src 'unsafe-inline'; img-src data: https:; media-src https:; font-src https:; form-action 'none'; base-uri 'none'`
  const navigation = `<script src="${location.origin}/vibe-preview.js" data-token="${previewToken}" data-pages="${encodeURIComponent(JSON.stringify(paths))}" data-page="${paths[index]}"></script>${needsMotion ? `<script defer src="${location.origin}/likha-motion.js"></script>` : ''}`
  frame.srcdoc = html
    .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`)
    .replace('</body>', `${navigation}</body>`)
}

async function exportSite(): Promise<void> {
  const zip = await buildSiteArchive(editor, current.name)
  downloadBlob('website.zip', zip as BlobPart, 'application/zip')
  ui.notify('Website ZIP is ready. Download a separate editable project backup to keep your design and drafts private.')
}

async function historyDialog(): Promise<void> {
  await save()
  const records = await store.history(current.id)
  const body = ui.openDialog('Version history')
  body.append(element(
    'p',
    `The ${store.historyVersions} most recent saves ${store.kind === 'cloud' ? 'in your workspace' : 'in this browser'}. Restoring creates a new revision; it does not erase later snapshots.`,
  ))
  records.forEach(record => body.append(ui.button(
    `Revision ${record.revision} · ${new Date(record.updatedAt).toLocaleString()}`,
    () => ui.confirmAction('Restore revision?', 'Your current saved work remains in recovery history.', async () => {
      const version = await store.version(current.id, record.revision)
      if (!version) throw new Error('This revision is no longer retained.')
      validateProject(version.data)
      const restored = await store.save({ ...current, name: version.name, data: version.data }, current.revision)
      await openProject(restored)
    }),
  )))
}

async function applyCms(next: ReturnType<LocalCms['get']>): Promise<void> {
  // CMS changes checkpoint the entire project; canvas undo starts fresh afterwards.
  await save()
  loading = true
  editor.UndoManager.stop()
  try {
    cms.apply(next)
    editor.UndoManager.clear()
  } finally {
    editor.UndoManager.start()
    loading = false
  }
  changed()
  await save()
  panels.renderPages()
  panels.renderCms()
  updateSelection()
}

function applyEditorMode(next: EditorMode, options: { announce?: boolean; persist?: boolean } = {}): void {
  const prev = document.body.dataset.mode as EditorMode | undefined
  // Capture a FLIP canvas snapshot before panel/chrome changes so the viewport glides smoothly to its new center.
  const snap = prev && prev !== next ? captureViewportSnapshot(document) : null
  document.body.dataset.mode = next
  const modeSelect = $<HTMLSelectElement>('mode')
  if (modeSelect && modeSelect.value !== next) modeSelect.value = next
  applyRailLabelsForMode(next)
  simpleMode?.setActive(next === 'simple')
  if (next === 'simple') {
    togglePanel('right', false)
  } else if (prev === 'simple' && !matchMedia('(max-width:760px)').matches) {
    togglePanel('right', true)
  }
  propertySearch?.refresh()
  if (options.persist !== false) saveEditorMode(next)
  if (prev && prev !== next) {
    triggerMotionClass(document.querySelector<HTMLElement>('.workspace'), 'likha-mode-pop', 360)
  }
  requestAnimationFrame(() => {
    editor?.refresh()
    fitCanvas(snap ? () => { animateViewportSwitch(document, snap) } : undefined)
  })
  if (options.announce) {
    const messages: Record<EditorMode, string> = {
      simple: 'Simple mode active. All styles and features stay synced across modes.',
      guided: 'Guided mode active. All styles and features stay synced across modes.',
      advanced: 'Advanced mode active. Full CSS controls unlocked.',
    }
    ui.notify(messages[next])
  }
}

function bindControls(): void {
  ui.action($('projects'), showProjects)
  ui.action($('rename'), () => ui.askName('Rename website', current.name, async name => {
    await save()
    current = { ...current, name }
    changed()
    await save()
    $('rename').textContent = name
    document.title = `${name} · Likha Web`
  }))
  ui.action($('save'), save)
  ui.action($('undo'), () => editor.UndoManager.undo())
  ui.action($('redo'), () => editor.UndoManager.redo())
  ui.action($('export'), exportSite)
  const aiButton = $('ai-assist')
  if (isPluginEnabled('ai-connector')) {
    aiButton.hidden = false
    ui.action(aiButton, () => {
      const rect = aiButton.getBoundingClientRect()
      return openFloatingAiCard(
        { ui, editor, siteName: current?.name || 'Likha Web Site', onChanged: changed },
        { x: rect.left, y: rect.bottom },
      )
    })
  }
  ui.action($('duplicate'), () => editor.runCommand('tlb-clone'))
  ui.action($('wrap-container'), () => { if (wrapInContainer(editor)) changed() })
  ui.action($('detach-component'), () => {
    if (detachComponentInstance(editor)) {
      changed()
      panels.renderComponents()
      updateSelection()
      ui.notify('Component instance unlinked.')
    }
  })
  ui.action($('delete'), () => editor.runCommand('tlb-delete'))
  ui.action($('manage-breakpoints'), dialogs.manageBreakpoints)
  ui.action($('manage-css-plugins'), dialogs.manageCssPlugins)
  ui.action($('import-css-plugin'), () => $<HTMLInputElement>('plugin-import-file').click())
  ui.action($('edit-custom-css'), dialogs.editCustomCss)
  ui.action($('insert-embed'), dialogs.insertEmbed)
  ui.action($('quick-insert-embed'), dialogs.insertEmbed)
  ui.action($('insert-custom-html'), dialogs.insertCustomHtml)
  ui.action($('quick-insert-html'), dialogs.insertCustomHtml)
  ui.action($('add-token'), dialogs.addToken)
  ui.action($('asset-url'), dialogs.addRemoteAsset)

  $<HTMLInputElement>('plugin-import-file').onchange = async event => {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      if (file.size > MAX_PLUGIN_FILE_BYTES) throw new Error('Plugin file exceeds the 128 KiB limit.')
      const plugin = parseCssPluginFile(file.name, await file.text())
      cssPlugins.install(plugin)
      changed()
      panels.renderCssPlugins()
      ui.notify(`Imported CSS plugin “${plugin.name}”.`)
    } catch (error) {
      ui.report(error)
    }
  }

  $<HTMLSelectElement>('interaction-hover').onchange = event => {
    const selected = editor.getSelected(); if (!selected) return
    setElementInteraction(selected, { hover: (event.target as HTMLSelectElement).value }); changed()
  }
  $<HTMLSelectElement>('interaction-entrance').onchange = event => {
    const selected = editor.getSelected(); if (!selected) return
    setElementInteraction(selected, { entrance: (event.target as HTMLSelectElement).value }); changed()
  }
  $<HTMLSelectElement>('interaction-motion').onchange = event => {
    const selected = editor.getSelected(); if (!selected) return
    setElementInteraction(selected, { motion: (event.target as HTMLSelectElement).value }); changed()
  }
  $<HTMLSelectElement>('interaction-speed').onchange = event => {
    const selected = editor.getSelected(); if (!selected) return
    setElementInteraction(selected, { speed: (event.target as HTMLSelectElement).value }); changed()
  }

  ui.action($('move-up'), () => { const c = editor.getSelected(); if (c?.parent() && c.index() > 0) c.move(c.parent()!, { at: c.index() - 1 }) })
  ui.action($('move-down'), () => { const c = editor.getSelected(); if (c?.parent() && c.index() < c.parent()!.components().length - 1) c.move(c.parent()!, { at: c.index() + 2 }) })
  ui.action($('add-page'), () => ui.askName('Add page', 'New page', name => {
    if (editor.Pages.getAll().length >= 100) throw new Error('This edition supports up to 100 pages per project.')
    const page = editor.Pages.add({ id: crypto.randomUUID(), name, component: '<main class="wrap"><h1>Your new page</h1><p>Make it your own.</p></main>' })
    if (!page) throw new Error('Could not create page.')
    syncSharedLayout(editor)
    editor.Pages.select(page)
    changed()
    panels.renderPages()
    closeMobilePanels()
  }))
  ui.action($('create-component'), () => {
    const selected = editor.getSelected()
    if (!selected || selected === editor.getWrapper()) return
    ui.askName('Create linked component', selected.getName(), name => {
      const symbol = editor.Components.addSymbol(selected)
      if (!symbol) return
      symbol.set('name', name)
      changed()
      panels.renderComponents()
    })
  })
  ui.action($('add-collection'), () => ui.askName('New collection', 'Articles', async name => {
    const next = cms.get()
    const collection: CmsCollection = { id: crypto.randomUUID(), name, entries: [] }
    next.collections.push(collection)
    await applyCms(next)
    selectedCollectionId = collection.id
    panels.renderCms()
  }))
  ui.action($('edit-header'), () => { selectShared(editor, 'header'); closeMobilePanels(); togglePanel('right', true) })
  ui.action($('edit-footer'), () => { selectShared(editor, 'footer'); closeMobilePanels(); togglePanel('right', true) })
  ui.action($('sync-layout'), () => { ensureSharedLayout(editor); changed(); ui.notify('Shared header and footer are present on every page.') })

  ui.action($('preview'), () => {
    snapshot()
    previewToken = crypto.randomUUID()
    renderPreview(editor.Pages.getAll().indexOf(editor.Pages.getSelected()!))
    preview.showModal()
  })
  ui.action($('preview-close'), () => preview.close())
  preview.addEventListener('close', () => { previewToken = undefined; preview.querySelector('iframe')!.srcdoc = '' })
  window.addEventListener('message', event => {
    const frame = preview.querySelector('iframe')!
    if (!preview.open || event.source !== frame.contentWindow || event.origin !== 'null' || !previewToken || event.data?.token !== previewToken || event.data?.type !== 'vibe:preview:navigate') return
    const index = editor.Pages.getAll().findIndex((page, at) => resolvePageFilename(page, at) === event.data.path)
    if (index >= 0) renderPreview(index)
    else ui.notify('External destinations open from your exported website. Preview stays inside this project.')
  })

  ui.action($('modal-close'), ui.closeDialog)
  ui.action($('toggle-left'), () => togglePanel('left'))
  ui.action($('toggle-right'), () => togglePanel('right'))
  ui.action($('more'), () => {
    const body = ui.openDialog('Website options')
    const actions = element('div', undefined, 'dialog-actions')
    actions.append(
      ui.button('Export editable project', exportProject),
      ui.button('Import project', () => $<HTMLInputElement>('import-file').click()),
      ui.button('Recovery history', historyDialog),
      ui.button('Switch light / dark theme', () => {
        setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
      }),
      ui.button(`Motion: ${readMotionPreference() === 'reduced' ? 'Reduced' : 'Smooth'}`, () => {
        const next = readMotionPreference() === 'reduced' ? 'auto' : 'reduced'
        setMotionPreference(next)
        ui.closeDialog()
        ui.notify(next === 'reduced' ? 'Reduced motion enabled for lower-power performance.' : 'Smooth animations enabled.')
      }),
      ui.button('Replay guided tour', () => { ui.closeDialog(); onboardingTour?.start(0) }),
      ui.button('Keyboard shortcuts', () => {
        const content = ui.openDialog('Keyboard shortcuts')
        content.append(element('p', 'Ctrl / Cmd + K: search pages, tools and settings. Ctrl / Cmd + S: save. Ctrl / Cmd + Z: undo. Ctrl / Cmd + Shift + Z or Y: redo. Ctrl / Cmd + C, X, V: copy, cut and paste elements. Ctrl / Cmd + D: duplicate. Delete / Backspace: remove selection. Right-click canvas: element context menu. Escape: select parent or close dialog. Double-click text: edit inline. Arrow keys on panel dividers: resize panels.'))
      }),
    )
    body.append(actions, element('p', `Likha Web — part of the Likha online presence suite (getlikha.com). Based on Silex by lexoyo and Silex Labs. Free software under AGPLv3. ${store.kind === 'cloud' ? 'You are using a private cloud workspace.' : 'You are using browser-local storage.'} Direct publishing connections and live collaboration are still in development.`))
    const source = element('a', 'Upstream source and credits')
    source.href = 'https://github.com/silexlabs/Silex'
    source.target = '_blank'
    source.rel = 'noopener noreferrer'
    body.append(source)
  })

  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(btn => ui.action(btn, () => {
    if (btn.getAttribute('aria-pressed') === 'true' && !document.body.classList.contains('left-closed')) togglePanel('left', false)
    else showTab(btn.dataset.tab!)
  }))
  ui.action($('close-left'), () => { togglePanel('left', false); document.querySelector<HTMLButtonElement>('[data-tab][aria-pressed="true"]')?.focus() })
  ui.action($('select-body'), () => editor.select(editor.getWrapper()))
  ui.action($('open-navigator'), () => showTab('layers'))
  bindInspectorTabs($('right-panel'))
  bindRailKeyboard(document.querySelector<HTMLElement>('.tool-tabs')!)
  propertySearch = bindPropertySearch(editor, $<HTMLInputElement>('style-search'), $('styles'), $('style-search-status'))
  $<HTMLInputElement>('layer-search').addEventListener('input', panels.renderLayerSearch)

  $<HTMLSelectElement>('current-page').onchange = event => {
    const page = editor.Pages.get((event.target as HTMLSelectElement).value)
    if (page) {
      editor.Pages.select(page)
      closeMobilePanels()
      requestAnimationFrame(() => triggerMotionClass(document.querySelector<HTMLElement>('.gjs-frame-wrapper'), 'likha-page-swap', 260))
    }
  }
  $<HTMLSelectElement>('zoom').onchange = () => {
    const snap = captureViewportSnapshot()
    fitCanvas(() => { animateViewportSwitch(document, snap) })
  }
  window.addEventListener('resize', () => fitCanvas())
  editor.on('device:select', () => {
    const selectedId = String(editor.Devices.getSelected()?.id || 'desktop')
    if ($<HTMLSelectElement>('device').value !== selectedId) $<HTMLSelectElement>('device').value = selectedId
    const snap = pendingViewportRect
    pendingViewportRect = null
    fitCanvas(() => { animateViewportSwitch(document, snap) })
    updateSelection()
  })
  matchMedia('(max-width:760px)').addEventListener('change', event => { if (event.matches) closeMobilePanels(); fitCanvas() })
  $<HTMLSelectElement>('device').onchange = event => {
    pendingViewportRect = captureViewportSnapshot()
    editor.Devices.select((event.target as HTMLSelectElement).value)
  }
  $<HTMLSelectElement>('selector-state').onchange = event => {
    editor.Selectors.setState((event.target as HTMLSelectElement).value)
    requestAnimationFrame(() => { updateSelection(); syncStatePreview(editor) })
  }
  $<HTMLSelectElement>('mode').onchange = event => applyEditorMode(parseEditorMode((event.target as HTMLSelectElement).value), { announce: true })
  $<HTMLInputElement>('block-search').oninput = event => {
    const query = (event.target as HTMLInputElement).value.toLowerCase().trim()
    editor.Blocks.render(editor.Blocks.getAll().filter((block: Block) => String(block.getLabel()).toLowerCase().includes(query)))
  }

  $<HTMLInputElement>('import-file').onchange = async event => {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      if (file.size > MAX_PROJECT_BYTES) throw new Error('File exceeds the 8 MiB import limit.')
      const parsed = parseProject(await file.text(), file.name.replace(/(\.likha|\.silex|\.html)?\.json$/i, ''))
      await createProject(parsed.name, false, parsed.data)
      if (parsed.importedFrom === 'silex-v3') {
        if (parsed.warnings?.length) {
          const body = ui.openDialog('Silex V3 project imported (experimental)')
          body.append(element('p', `Imported “${parsed.name}” as a new Likha Web site. Some Silex V3 features were adjusted for compatibility and security:`))
          const list = element('ul')
          parsed.warnings.forEach(w => list.append(element('li', w)))
          body.append(list)
        } else {
          ui.notify('Imported Silex V3 project (experimental) as a new website.')
        }
      } else {
        ui.notify('Imported as a new website. Your existing projects are preserved.')
      }
    } catch (error) {
      ui.report(error)
    }
  }

  const assetInput = $<HTMLInputElement>('asset-upload')
  const handleAssetUpload = async (files: FileList | File[]) => {
    if (!files.length) return
    await uploadImageAssets(editor, files, {
      onChanged: () => { changed(); panels.renderAssets() },
      onError: ui.report,
      onAdded: added => {
        ui.notify(added.length === 1 ? `Uploaded "${added[0].name}".` : `Uploaded ${added.length} images.`)
      },
    })
  }
  assetInput.onchange = async event => {
    const input = event.target as HTMLInputElement
    const files = Array.from(input.files || [])
    input.value = ''
    await handleAssetUpload(files)
  }
  const assetsPane = document.querySelector<HTMLElement>('[data-pane="assets"]')
  const assetDropLabel = assetInput.closest<HTMLElement>('.file-label')
  if (assetsPane) {
    assetsPane.addEventListener('dragover', event => {
      if (!event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      assetDropLabel?.classList.add('is-dragover')
    })
    assetsPane.addEventListener('dragleave', event => {
      if (event.relatedTarget && assetsPane.contains(event.relatedTarget as Node)) return
      assetDropLabel?.classList.remove('is-dragover')
    })
    assetsPane.addEventListener('drop', event => {
      if (!event.dataTransfer?.files?.length) return
      event.preventDefault()
      assetDropLabel?.classList.remove('is-dragover')
      void handleAssetUpload(event.dataTransfer.files)
    })
  }

  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save().catch(ui.report) }
  })
  window.addEventListener('beforeunload', event => { if (generation !== savedGeneration) { event.preventDefault(); event.returnValue = '' } })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save().catch(ui.report) })

  for (const side of ['left', 'right'] as const) {
    const handle = document.querySelector<HTMLElement>(`.${side}-resize`)!
    const min = PANEL_MIN_WIDTH[side]
    const resize = (width: number) => {
      const next = Math.max(min, Math.min(PANEL_MAX_WIDTH, width))
      document.documentElement.style.setProperty(`--${side}-width`, `${next}px`)
      handle.setAttribute('aria-valuenow', String(next))
      editor.refresh()
      fitCanvas()
    }
    handle.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        resize(Number(handle.getAttribute('aria-valuenow')) + (event.key === 'ArrowRight' ? 16 : -16) * (side === 'left' ? 1 : -1))
      }
    })
    handle.addEventListener('pointerdown', event => {
      const start = event.clientX
      const initial = Number(handle.getAttribute('aria-valuenow'))
      handle.setPointerCapture(event.pointerId)
      handle.onpointermove = move => resize(initial + (move.clientX - start) * (side === 'left' ? 1 : -1))
      const stop = () => { handle.onpointermove = null; handle.onpointerup = null; handle.onpointercancel = null }
      handle.onpointerup = stop
      handle.onpointercancel = stop
    })
  }
}

async function start(): Promise<void> {
  const disposeIcons = installIcons(document.body)
  const initialModeParam = new URL(location.href).searchParams.get('mode')
  const initialMode: EditorMode = initialModeParam ? parseEditorMode(initialModeParam) : readSavedMode()
  document.body.dataset.mode = initialMode
  $<HTMLSelectElement>('mode').value = initialMode
  applyRailLabelsForMode(initialMode)
  if (initialMode === 'simple') togglePanel('right', false)
  applyTheme()
  applyMotionPreference()
  installPageTransitions()

  store = await openRepository()
  const badge = document.querySelector<HTMLElement>('.brand small')
  if (badge && store.kind === 'cloud') badge.textContent = 'Private cloud workspace'
  if (store.kind === 'cloud') {
    document.querySelectorAll<HTMLElement>('.panel-footnote').forEach(note => {
      note.textContent = 'Cloud autosave runs at most every 30 seconds. Save explicitly before leaving, and download independent backups.'
    })
  }

  editor = createGrapesEditor({
    onInsertBlock: content => insert(content),
    onCloseMobilePanels: closeMobilePanels,
    onNotify: ui.notify,
    onAssetChanged: () => { changed(); panels.renderAssets() },
    onReportError: ui.report,
  })

  panels = createEditorPanels({
    ui,
    getEditor: () => editor,
    getCms: () => cms,
    getTokens: () => tokens,
    getCssPlugins: () => cssPlugins,
    getSelectedCollectionId: () => selectedCollectionId,
    setSelectedCollectionId: id => { selectedCollectionId = id },
    onSimpleModeRender: () => simpleMode?.render(),
    changed,
    insert,
    closeMobilePanels,
    updateSelection,
    editCmsEntry: (collectionId, entryId) => dialogs.editCmsEntry(collectionId, entryId),
    applyCms,
  })

  dialogs = createEditorDialogs({
    ui,
    getEditor: () => editor,
    getCms: () => cms,
    getBreakpoints: () => breakpoints,
    getTokens: () => tokens,
    getCustomCss: () => customCss,
    getCssPlugins: () => cssPlugins,
    changed,
    insert,
    closeMobilePanels,
    fitCanvas,
    updateSelection,
    renderCssPlugins: panels.renderCssPlugins,
    renderTokens: panels.renderTokens,
    renderAssets: panels.renderAssets,
    applyCms,
  })

  editor.on('load', () => {
    $('selectors').replaceChildren(editor.Selectors.render([]))
    configureInspector(editor, {
      onPickBackgroundImage: apply => {
        const assets = editor.Assets.getAll()
        const body = ui.openDialog('Choose background image')
        if (!assets.length) {
          body.append(
            element('p', 'No images in your library yet. Upload an image or add an HTTPS URL in the Assets panel first.'),
            ui.button('Open Assets panel', () => { ui.closeDialog(); showTab('assets') }, true),
          )
          return
        }
        assets.forEach((asset: Asset, index: number) => {
          const src = asset.getSrc()
          const name = String(asset.get('name') || `Image ${index + 1}`)
          const btn = ui.button(name, () => { apply(src); changed(); ui.closeDialog() })
          btn.className = 'asset-row'
          const img = element('img')
          img.src = src
          img.alt = ''
          btn.prepend(img)
          body.append(btn)
        })
      },
    })
    fitCanvas()
    updateSelection()
  })
  editor.on('destroy', () => {
    disposeIcons()
    propertySearch?.dispose()
    if (selectionFrame !== undefined) cancelAnimationFrame(selectionFrame)
  })

  editor.on('update', changed)
  editor.on('style:property:update style:target', () => syncStatePreview(editor))
  editor.on('canvas:frame:load:body page:select', () => syncInteractionsCanvasCss(editor))
  editor.on('component:selected component:deselected undo redo selector:state', updateSelection)
  editor.on('page:select', panels.renderPages)
  editor.on('asset:add asset:remove', panels.renderAssets)
  let layerRefresh: ReturnType<typeof setTimeout> | undefined
  editor.on('component:add component:remove component:update', () => {
    if ($<HTMLInputElement>('layer-search').value) {
      clearTimeout(layerRefresh)
      layerRefresh = setTimeout(panels.renderLayerSearch, 80)
    }
  })
  editor.on('destroy', () => clearTimeout(layerRefresh))

  cms = new LocalCms(editor)
  localSearch = new LocalSearch(editor)
  localStore = new LocalStore(editor)
  const syncSearchAttr = (attr: string, val: string) => {
    const sel = editor.getSelected()
    if (!sel || sel === editor.getWrapper()) return
    const next = { ...(sel.getAttributes?.() ?? {}) }
    if (val.trim()) next[attr] = val.trim()
    else delete next[attr]
    sel.setAttributes(next)
    changed()
  }
  const tagsInput = document.getElementById('search-tags-input') as HTMLInputElement | null
  const targetInput = document.getElementById('search-target-input') as HTMLInputElement | null
  const exclInput = document.getElementById('search-exclude-check') as HTMLInputElement | null
  if (tagsInput) tagsInput.onchange = () => syncSearchAttr('data-likha-tags', tagsInput.value)
  if (targetInput) targetInput.onchange = () => syncSearchAttr('data-likha-search-target', targetInput.value)
  if (exclInput) exclInput.onchange = () => syncSearchAttr('data-likha-search', exclInput.checked ? 'exclude' : '')
  breakpoints = new BreakpointManager(editor)
  tokens = new DesignTokenManager(editor)
  customCss = new CustomCssManager(editor)
  cssPlugins = new CssPluginManager(editor)

  const contextMenu = attachContextMenuAndShortcuts(editor, {
    onCreateComponent: selected => ui.askName('Create linked component', selected.getName(), name => {
      const symbol = editor.Components.addSymbol(selected)
      if (!symbol) return
      symbol.set('name', name)
      changed()
      panels.renderComponents()
    }),
    onUseAi: isPluginEnabled('ai-connector')
      ? anchor => {
        void openFloatingAiCard({ ui, editor, siteName: current?.name || 'Likha Web Site', onChanged: changed }, anchor)
      }
      : undefined,
    onNotify: ui.notify,
  })
  simpleMode = createSimpleModeController({
    editor,
    toolbar: $('simple-toolbar'),
    getTokens: () => tokens.list(),
    onChanged: changed,
    onOpenPanel: tab => showTab(tab),
    onOpenInspector: (tab = 'style') => { togglePanel('right', true); $(tab === 'settings' ? 'settings-tab' : 'style-tab').click() },
    onDuplicate: () => editor.runCommand('tlb-clone'),
    onDelete: () => editor.runCommand('tlb-delete'),
    onMoveUp: () => $('move-up').click(),
    onMoveDown: () => $('move-down').click(),
  })
  editor.on('destroy', () => { closeFloatingAiCard(); contextMenu.dispose(); simpleMode?.dispose(); onboardingTour?.stop() })
  editor.on('vibe:cms:change', () => { changed(); panels.renderPages(); panels.renderCms() })

  bindControls()
  bindEditorPalette({
    editor,
    dialogs,
    save,
    exportProject,
    historyDialog,
    showTab,
    togglePanel,
    applyEditorMode,
    fitCanvas,
    updateSelection,
    closeMobilePanels,
    replayTour: () => onboardingTour?.start(0),
    onError: ui.report,
  })

  const parameters = new URL(location.href).searchParams
  const suppressTour = parameters.has('notour')
  const requestedTemplate = parameters.get('new')
  const requestedProject = parameters.get('project')
  const records = await store.list()
  if (requestedProject) {
    const record = await store.get(requestedProject)
    if (!record) throw new Error('This site was removed or is not available in this browser. Open the site dashboard to choose another site.')
    await openProject(record)
  } else if (records.length) {
    const latest = await store.get(records.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0].id)
    if (!latest) throw new Error('This site was removed. Open the dashboard to choose another site.')
    await openProject(latest)
  } else {
    const template = isTemplateId(requestedTemplate) ? requestedTemplate : 'studio'
    current = await store.save(
      { id: crypto.randomUUID(), name: templateCatalog.find(item => item.id === template)!.defaultName, revision: 0, updatedAt: '', data: createTemplate(template, editor.Parser.parseCss(baseCss)) },
      0,
    )
    await openProject(current)
  }
  if (isTemplateId(requestedTemplate) && records.length && !requestedProject) {
    await createProject(requestedTemplate === 'blank' ? 'Untitled website' : 'My website', false, createTemplate(requestedTemplate, editor.Parser.parseCss(baseCss)))
  }

  history.replaceState(null, '', `/editor?project=${encodeURIComponent(current.id)}`)
  await save()
  if (matchMedia('(max-width:760px)').matches) {
    editor.Devices.select('mobile')
    $<HTMLSelectElement>('device').value = 'mobile'
  }
  fitCanvas()
  closeMobilePanels()
  if (matchMedia('(min-width:761px) and (max-width:1100px)').matches) togglePanel('left', false)
  applyEditorMode(initialMode, { announce: false, persist: false })
  updateSelection()
  attachRuntimeAttributeGuard(editor, ui.notify)
  status(store.savedLabel)

  // Enable real-time collaboration UI only when backed by the cloud platform.
  if (store.kind === 'cloud') {
    const account = currentAccount()
    if (account) {
      $('collab-bar').hidden = false
      const dialogHost = { ui, getProjectId: () => current.id, getCurrentUserId: () => account.id }
      $('collab-share').onclick = () => { void openShareDialog(dialogHost) }
      $('collab-chat').onclick = () => { void openChatDialog(dialogHost).then(fn => { liveChatAppend = fn }) }
      $('publish-site').onclick = () => {
        void openPublishDialog({ ui, editor, getProjectId: () => current.id, getProjectName: () => current.name })
      }
      const connectCollab = () => {
        collab?.dispose()
        collab = new CollabClient({
          projectId: current.id,
          currentUserId: account.id,
          avatarsContainer: $('collab-avatars'),
          cursorOverlay: $('collab-cursors'),
          onChat: msg => { liveChatAppend?.(msg) },
          onRevoked: () => {
            ui.notify('Your access to this site was revoked.', true)
            setTimeout(() => location.assign('/dashboard'), 1200)
          },
          onRevision: event => {
            if (event.updatedById === account.id || event.revision <= current.revision) return
            if (generation === savedGeneration) {
              void store.get(current.id).then(fresh => {
                if (fresh && generation === savedGeneration) {
                  void openProject(fresh).then(() => ui.notify(`Synced revision ${fresh.revision} from ${event.updatedBy}.`))
                }
              })
            } else {
              ui.notify(`${event.updatedBy} saved revision ${event.revision}. Export your backup or reload before saving to avoid a conflict.`, true)
            }
          },
        })
        collab.connect()
      }
      connectCollab()
      const canvasArea = $('canvas')
      canvasArea.addEventListener('pointermove', event => {
        const rect = canvasArea.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        collab?.sendPresence({
          pageId: editor.Pages.getSelected()?.getId() || '',
          selectedId: editor.getSelected()?.getId() || '',
          cursor: { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height },
        })
      })
      editor.on('page:select component:selected', () => {
        collab?.sendPresence({
          pageId: editor.Pages.getSelected()?.getId() || '',
          selectedId: editor.getSelected()?.getId() || '',
        })
      })
      editor.on('destroy', () => collab?.dispose())
    }
  }

  onboardingTour = createOnboardingTour({
    onFinish: outcome => {
      ui.notify(outcome === 'completed' ? 'Tour complete — happy building!' : 'Tutorial skipped. You can replay it anytime from Website options.')
    },
  })
  if (shouldAutoStartTour() && !suppressTour) {
    setTimeout(() => onboardingTour?.start(0), 380)
  }
}

start().catch(error => {
  status('Could not open workspace')
  ui.report(error)
})
