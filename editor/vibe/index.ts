// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import './styles.scss'
import './ui/workspace.scss'
import './ui/command-palette.scss'
import { applyTheme, setTheme } from './ui/theme'
import { iconMarkup, installIcons, IconName } from './ui/icons'
import { bindInspectorTabs, bindPropertySearch, bindRailKeyboard, configureInspector } from './ui/inspector'
import { Command, createCommandPalette } from './ui/command-palette'
import grapesjs, { Component, Editor, ProjectData } from 'grapesjs'
import basicBlocks from 'grapesjs-blocks-basic'
import forms from 'grapesjs-plugin-forms'
import { blocksPlugin } from '~/editor/grapesjs/blocks'
import bodyRemap from '~/editor/grapesjs/body-remap'
import cssProps from '~/editor/grapesjs/css-props'
import { semanticPlugin } from '~/editor/grapesjs/semantic'
import { buildSiteArchive, renderPage } from './site-export'
import { LocalCms } from './cms'
import { CmsCollection, CmsEntry } from './cms-data'
import { ensureSharedLayout, selectShared, syncSharedLayout } from './shared-layout'
import { baseCss, initialProject, sections, createTemplate, isTemplateId, templateCatalog } from './templates'
import { ProjectRecord, ProjectRepository } from './project-store'
import { currentAccount, openRepository } from './platform-client'
import { MAX_PROJECT_BYTES, pageFilename, parseProject, safeUrl, serializeProject, validateProject } from './project-format'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
let store: ProjectRepository
let editor: Editor
let cms: LocalCms
let selectedCollectionId: string | undefined
let current: ProjectRecord
let generation = 0
let savedGeneration = 0
let loading = false
let pendingSave: Promise<void> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined
let previewToken: string | undefined
let noticeTimer: ReturnType<typeof setTimeout>
let propertySearch: ReturnType<typeof bindPropertySearch> | undefined
const modal = $<HTMLDialogElement>('modal')
const preview = $<HTMLDialogElement>('preview-dialog')

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) {
  const el = document.createElement(tag)
  if (text !== undefined) el.textContent = text
  if (className) el.className = className
  return el
}
function notify(message: string, persistent = false) {
  clearTimeout(noticeTimer)
  $('notice').textContent = message
  $('notice').hidden = false
  if (!persistent) noticeTimer = setTimeout(() => $('notice').hidden = true, 7000)
}
function report(error: unknown) {
  const message = error instanceof Error ? error.message : 'The operation failed. Your current edits remain open.'
  notify(message, true)
  if (modal.open) {
    let notice = $('modal-body').querySelector<HTMLElement>('.vibe-inline-error')
    if (!notice) { notice = element('p', '', 'vibe-inline-error'); notice.setAttribute('role', 'alert'); $('modal-body').prepend(notice) }
    notice.textContent = message
  }
}
function action(button: HTMLElement, run: () => unknown) {
  button.addEventListener('click', () => { Promise.resolve().then(run).catch(report) })
}
function button(text: string, run: () => unknown, primary = false) {
  const btn = element('button', text, primary ? 'primary' : '')
  action(btn, run)
  return btn
}
function openDialog(title: string) {
  if (modal.open) modal.close()
  $('modal-title').textContent = title
  $('modal-body').replaceChildren()
  modal.showModal()
  return $('modal-body')
}
function field(label: string, value = '') {
  const wrapper = element('label', label)
  const input = element('input')
  input.value = value
  input.maxLength = 120
  wrapper.append(input)
  return { wrapper, input }
}
function askName(title: string, initial: string, next: (name: string) => unknown) {
  const body = openDialog(title)
  const form = element('form')
  const { wrapper, input } = field('Name', initial)
  input.required = true
  const submit = element('button', 'Continue', 'primary')
  submit.type = 'submit'
  form.append(wrapper, submit)
  form.addEventListener('submit', event => {
    event.preventDefault()
    const name = input.value.trim()
    if (!name) { input.setCustomValidity('Enter a name.'); input.reportValidity(); return }
    modal.close()
    Promise.resolve().then(() => next(name)).catch(report)
  })
  input.oninput = () => input.setCustomValidity('')
  body.append(form)
  input.focus()
  input.select()
}
function confirmAction(title: string, message: string, next: () => unknown) {
  const body = openDialog(title)
  body.append(element('p', message), button('Confirm', () => { modal.close(); return next() }, true), button('Cancel', () => modal.close()))
}
function status(text: string) { $('save-status').textContent = text }
function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = element('a')
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function exportProject() {
  download(`${current.name.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80)}.silex.json`, serializeProject(current.name, editor.getProjectData()), 'application/json')
}
function snapshot(): ProjectData {
  const data = editor.getProjectData()
  validateProject(data)
  if (new Blob([JSON.stringify(data)]).size > MAX_PROJECT_BYTES) throw new Error('Project exceeds the 8 MiB local limit. Export your edits and reduce image sizes.')
  return data
}
async function save(): Promise<void> {
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (pendingSave) { await pendingSave; if (generation === savedGeneration) return; return save() }
  if (generation === savedGeneration) return
  status('Saving…')
  const atGeneration = generation
  pendingSave = (async () => {
    const saved = await store.save({ ...current, data: snapshot() }, current.revision)
    current = saved
    savedGeneration = atGeneration
    status(generation === savedGeneration ? store.savedLabel : 'Unsaved changes')
  })()
  try { await pendingSave }
  catch (error) { status('Not saved · export a backup'); throw error }
  finally { pendingSave = undefined }
}
function changed() {
  if (loading) return
  generation++
  status('Unsaved changes')
  if (store.kind === 'local') { clearTimeout(saveTimer); saveTimer = undefined }
  if (!saveTimer) saveTimer = setTimeout(() => { save().catch(report) }, store.kind === 'cloud' ? 30000 : 1000)
  updateSelection()
}
async function openProject(project: ProjectRecord) {
  if (current) await save()
  validateProject(project.data)
  const previousData = current ? editor.getProjectData() : undefined
  let layoutChanged: boolean
  loading = true
  try {
    const projectData = structuredClone(project.data)
    if (typeof projectData.styles === 'string') projectData.styles = editor.Parser.parseCss(projectData.styles)
    editor.loadProjectData(projectData)
    layoutChanged = ensureSharedLayout(editor)
    current = project
    $('rename').textContent = project.name
    generation = savedGeneration = 0
    editor.UndoManager.clear()
    editor.clearDirtyCount()
    status(store.savedLabel)
    renderPages(); renderComponents(); renderAssets(); renderCms(); updateSelection()
    modal.close()
    document.title = `${project.name} · Silex Vibe`
  } catch (error) {
    if (previousData) editor.loadProjectData(previousData)
    throw error
  } finally { loading = false }
  if (layoutChanged) changed()
}
async function createProject(name: string, template: boolean, data?: ProjectData) {
  await save()
  const project = await store.save({ id: crypto.randomUUID(), name, data: data ?? initialProject(template, editor.Parser.parseCss(baseCss)), revision: 0, updatedAt: '' }, 0)
  await openProject(project)
}
async function showProjects() {
  await save()
  const records = (await store.list()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const body = openDialog('Your websites')
  body.append(element('p', store.kind === 'local' ? 'Stored on this device, in this browser. Export project files to keep independent backups or move to another device.' : 'Saved privately to your account. Download editable backups for independent safekeeping.'))
  const actions = element('div', undefined, 'dialog-actions')
  actions.append(button('Open site dashboard', () => { location.assign('/dashboard') }), button('New website', () => {
    const content = openDialog('Create a website')
    content.append(element('p', 'Start from a responsive studio template or a simple blank page.'), button('Studio template', () => askName('Name your website', 'My studio', name => createProject(name, true)), true), button('Blank website', () => askName('Name your website', 'Untitled website', name => createProject(name, false))))
  }, true), button('Import project', () => $<HTMLInputElement>('import-file').click()))
  body.append(actions)
  for (const record of records) {
    const row = element('article', undefined, 'project-row')
    row.append(element('h3', record.name), element('small', `Saved ${new Date(record.updatedAt).toLocaleString()} · revision ${record.revision}`))
    const controls = element('div', undefined, 'dialog-actions')
    controls.append(button('Open', async () => {
      const latest = await store.get(record.id)
      if (!latest) throw new Error('This project was removed in another tab.')
      await openProject(latest)
    }), button('Duplicate', async () => { const latest = await store.get(record.id); if (!latest) throw new Error('This site was removed.'); await createProject(`${latest.name.slice(0, 110)} copy`, false, latest.data) }), button('Delete', () => confirmAction('Delete website?', `Permanently delete “${record.name}” and its local recovery history? Export a project backup first.`, async () => {
      await store.remove(record.id, record.revision)
      if (record.id === current.id) {
        // The active project is clean because showProjects awaited save().
        const remaining = await store.list()
        if (remaining.length) { const next = await store.get(remaining[0].id); if (next) await openProject(next) }
        else await createProject('Untitled website', false)
      }
      await showProjects()
    })))
    row.append(controls); body.append(row)
  }
}
function renderPages() {
  const pageSelect = $<HTMLSelectElement>('current-page')
  pageSelect.replaceChildren()
  editor.Pages.getAll().forEach(page => {
    const option = element('option', page.getName() || 'Untitled page')
    option.value = page.getId(); option.selected = page === editor.Pages.getSelected(); pageSelect.append(option)
  })
  renderLayerSearch()
  $('pages-list').replaceChildren()
  editor.Pages.getAll().forEach((page, index) => {
    const row = element('div', undefined, 'item-row')
    const title = button(page.getName() || 'Untitled page', () => { editor.Pages.select(page); closeMobilePanels() })
    title.className = 'item-title'
    title.setAttribute('aria-pressed', String(page === editor.Pages.getSelected()))
    title.append(element('small', `${page.get('vibeCmsEntryId') ? 'CMS · ' : ''}${pageFilename(page.getId(), index)}`))
    row.append(title, button('Edit', () => {
      const body = openDialog('Page settings')
      if (page.get('vibeCmsEntryId')) {
        body.append(element('p', 'This page is generated from a CMS entry. Edit the source entry to change its title, content, or draft status.'), button('Edit CMS entry', () => editCmsEntry(String(page.get('vibeCmsCollectionId')), String(page.get('vibeCmsEntryId')))))
        return
      }
      const nameField = field('Page name', page.getName())
      const seoField = field('Search title', String(page.get('seoTitle') || page.getName()))
      body.append(nameField.wrapper, seoField.wrapper, button('Save settings', () => {
        if (!nameField.input.value.trim()) throw new Error('Enter a page name.')
        page.set({ name: nameField.input.value.trim(), seoTitle: seoField.input.value.trim() })
        changed(); renderPages(); modal.close()
      }, true))
      if (page.get('vibeCmsEntryId')) body.append(element('p', 'This detail page is generated from a CMS entry. Edit its content or return it to draft in the CMS panel.'))
      if (editor.Pages.getAll().length > 1 && !page.get('vibeCmsEntryId')) body.append(button('Delete page', () => confirmAction('Delete page?', 'This removes the page from the project. Earlier saved revisions are available in History.', () => { editor.Pages.remove(page); changed(); renderPages() })))
    }))
    $('pages-list').append(row)
  })
}
function renderComponents() {
  const list = $('components-list')
  list.replaceChildren()
  const symbols = editor.Components.getSymbols().filter(symbol => !symbol.get('vibeSharedRole'))
  if (!symbols.length) list.append(element('p', 'Select a section, then create a component.', 'panel-heading'))
  symbols.forEach(symbol => {
    const row = element('div', undefined, 'item-row')
    row.append(button(symbol.get('name') || symbol.getName(), () => {
      const instance = editor.Components.addSymbol(symbol)
      editor.getWrapper()!.append(instance)
      editor.select(instance)
      closeMobilePanels()
    }))
    list.append(row)
  })
}
function renderAssets() {
  $('assets-list').replaceChildren()
  editor.Assets.getAll().forEach(asset => {
    const btn = button('Insert image', () => {
      const selected = editor.getSelected()
      if (selected?.is('image')) selected.set('src', asset.getSrc())
      else insert({ type: 'image', src: asset.getSrc(), attributes: { alt: 'Describe this image' } })
      closeMobilePanels()
    })
    btn.className = 'asset-row'
    const img = element('img'); img.src = asset.getSrc(); img.alt = ''
    btn.prepend(img)
    $('assets-list').append(btn)
  })
}
function insert(content: string | Record<string, unknown>) {
  const selected = editor.getSelected()
  const parent = selected && editor.Components.canMove(selected, content).result ? selected : editor.getWrapper()!
  const footer = parent === editor.getWrapper() ? parent.components().find(component => editor.Components.getSymbolInfo(component).main?.get('vibeSharedRole') === 'footer') : undefined
  const added = parent.append(content, footer ? { at: footer.index() } : {})
  if (added[0]) editor.select(added[0])
}
function closeMobilePanels() {
  if (matchMedia('(max-width:760px)').matches) { togglePanel('left', false); togglePanel('right', false) }
}
function fitCanvas() {
  if (!editor) return
  const zoom = $<HTMLSelectElement>('zoom').value
  editor.refresh()
  editor.Canvas.fitViewport({ ignoreHeight: true, gap: 16, zoom: value => zoom === 'fit' ? Math.min(100, Math.max(10, value)) : Number(zoom) })
}
function togglePanel(side: 'left' | 'right', open?: boolean) {
  const isOpen = open ?? document.body.classList.contains(`${side}-closed`)
  if (isOpen && matchMedia('(max-width:760px)').matches) {
    const other = side === 'left' ? 'right' : 'left'
    document.body.classList.add(`${other}-closed`)
    $(`toggle-${other}`).setAttribute('aria-expanded', 'false')
  }
  document.body.classList.toggle(`${side}-closed`, !isOpen)
  $(`toggle-${side}`).setAttribute('aria-expanded', String(isOpen))
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(button => button.setAttribute('aria-expanded', String(button.getAttribute('aria-pressed') === 'true' && !document.body.classList.contains('left-closed'))))
  editor.refresh()
  fitCanvas()
}
function updateSelection() {
  const selected = editor.getSelected()
  const editable = !!selected && selected !== editor.getWrapper()
  $('selection-name').textContent = selected?.getName() || 'No selection'
  $('selection-tag').textContent = selected ? String(selected.get('tagName') || 'body') : 'Element'
  $('inspector-empty').hidden = Boolean(selected)
  $('inspector-content').hidden = !selected
  const device = editor.Devices.getSelected()
  $('inspector-breakpoint').textContent = parseFloat(device?.get('widthMedia') || '0') > 0 ? `Overrides ≤ ${device!.get('widthMedia')}` : 'Base styles'
  propertySearch?.refresh()
  $('selection-help').textContent = editor.Pages.getSelected()?.get('vibeCmsEntryId') ? 'CMS detail page. Edit its content in CMS; the header and footer remain shared.' : selected ? 'Edit styles below. Double-click text on the canvas to write.' : 'Click the canvas or choose a layer.'
  $<HTMLButtonElement>('duplicate').disabled = !editable || selected?.get('copyable') === false
  $<HTMLButtonElement>('delete').disabled = !editable || selected?.get('removable') === false
  ;['move-up', 'move-down'].forEach(id => $<HTMLButtonElement>(id).disabled = !editable || selected?.get('draggable') === false)
  $<HTMLButtonElement>('create-component').disabled = !editable || !!(selected && editor.Components.getSymbolInfo(selected).isSymbol)
  $<HTMLButtonElement>('undo').disabled = !editor.UndoManager.hasUndo()
  $<HTMLButtonElement>('redo').disabled = !editor.UndoManager.hasRedo()
  $('breadcrumbs').replaceChildren()
  const ancestors: Component[] = []
  for (let component = selected; component; component = component.parent()) ancestors.unshift(component)
  ancestors.forEach(component => $('breadcrumbs').append(button(component.getName(), () => editor.select(component))))
}
function showTab(tab: string) {
  document.querySelectorAll<HTMLElement>('[data-pane]').forEach(pane => pane.hidden = pane.dataset.pane !== tab)
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.tab === tab)))
  const names: Record<string, string> = { blocks: 'Add elements', pages: 'Pages', layers: 'Navigator', components: 'Components', assets: 'Assets', cms: 'Content collections', site: 'Site settings' }
  $('panel-title').textContent = names[tab] || 'Design tools'
  togglePanel('left', true)
  if (tab === 'layers') renderLayerSearch()
  if (tab === 'pages') renderPages()
  if (tab === 'components') renderComponents()
  if (tab === 'assets') renderAssets()
  if (tab === 'cms') renderCms()
}
function renderLayerSearch() {
  if (!editor) return
  const query = $<HTMLInputElement>('layer-search').value.trim().toLowerCase()
  const results = $('layer-results')
  results.replaceChildren(); results.hidden = !query; $('layers').hidden = Boolean(query)
  if (!query) return
  let visited = 0
  let matched = 0
  const walk = (component: Component, path: string[]) => {
    if (++visited > 10000) return
    const name = component.getName()
    const text = `${name} ${component.getId()} ${component.get('tagName')} ${component.get('content') || ''}`.toLowerCase()
    if (component.get('type') !== 'textnode' && text.includes(query)) {
      if (++matched <= 100) {
        const result = button(name, () => { editor.select(component); closeMobilePanels() })
        result.className = 'layer-result'
        result.append(element('small', [...path, String(component.get('tagName') || 'element')].join(' / ')))
        results.append(result)
      }
    }
    component.components().forEach(child => { if (visited < 10000) walk(child, [...path, name]) })
  }
  const root = editor.getWrapper()
  if (root) walk(root, [])
  const message = !matched ? 'No matching elements on this page.' : matched > 100 ? 'Showing the first 100 matching elements.' : `${matched} matching ${matched === 1 ? 'element' : 'elements'} on this page.`
  results.prepend(element('p', visited >= 10000 ? `${message} Search is limited to the first 10,000 elements.` : message, 'search-status'))
}
function pageOutput(index: number): string { return renderPage(editor, index, current.name) }
function renderPreview(index: number) {
  const frame = preview.querySelector('iframe')!
  const paths = editor.Pages.getAll().map((page, at) => pageFilename(page.getId(), at))
  const csp = `default-src 'none'; script-src ${location.origin}/vibe-preview.js; style-src 'unsafe-inline'; img-src data: https:; media-src https:; font-src https:; form-action 'none'; base-uri 'none'`
  const navigation = `<script src="${location.origin}/vibe-preview.js" data-token="${previewToken}" data-pages="${encodeURIComponent(JSON.stringify(paths))}" data-page="${paths[index]}"></script>`
  frame.srcdoc = pageOutput(index).replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`).replace('</body>', `${navigation}</body>`)
}
async function exportSite() {
  const zip = await buildSiteArchive(editor, current.name)
  download('website.zip', zip as BlobPart, 'application/zip')
  notify('Website ZIP is ready. Download a separate editable project backup to keep your design and drafts private.')
}
async function historyDialog() {
  await save()
  const records = await store.history(current.id)
  const body = openDialog('Version history')
  body.append(element('p', `The ${store.historyVersions} most recent saves ${store.kind === 'cloud' ? 'in your workspace' : 'in this browser'}. Restoring creates a new revision; it does not erase later snapshots.`))
  records.forEach(record => body.append(button(`Revision ${record.revision} · ${new Date(record.updatedAt).toLocaleString()}`, () => confirmAction('Restore revision?', 'Your current saved work remains in recovery history.', async () => {
    const version = await store.version(current.id, record.revision)
    if (!version) throw new Error('This revision is no longer retained.')
    validateProject(version.data)
    const restored = await store.save({ ...current, name: version.name, data: version.data }, current.revision)
    await openProject(restored)
  }))))
}
async function applyCms(next: ReturnType<LocalCms['get']>) {
  // CMS changes checkpoint the entire project; canvas undo starts fresh afterwards.
  await save()
  loading = true
  editor.UndoManager.stop()
  try {
    cms.apply(next)
    editor.UndoManager.clear()
  } finally { editor.UndoManager.start(); loading = false }
  changed()
  await save()
  renderPages(); renderCms(); updateSelection()
}
function renderCms() {
  if (!cms) return
  const panel = $('cms-panel')
  panel.replaceChildren()
  const data = cms.get()
  if (!data.collections.length) {
    panel.append(element('p', 'Create a collection for articles, projects, or news. Each entry has a title, URL slug, summary, body and optional image.', 'panel-heading'))
    return
  }
  const selected = data.collections.find(collection => collection.id === selectedCollectionId) || data.collections[0]
  selectedCollectionId = selected.id
  const label = element('label', 'Collection', 'cms-collection-select')
  const select = element('select')
  data.collections.forEach(collection => {
    const option = element('option', collection.name); option.value = collection.id; option.selected = collection.id === selected.id; select.append(option)
  })
  select.onchange = () => { selectedCollectionId = select.value; renderCms() }
  label.append(select)
  panel.append(label)
  const actions = element('div', undefined, 'cms-actions')
  actions.append(button('Add entry', () => editCmsEntry(selected.id)), button('Insert collection list', () => { cms.insertCollection(selected.id); closeMobilePanels() }), button('Collection settings', () => {
    const body = openDialog('Collection settings')
    body.append(element('p', 'Collection fields: title, slug, summary, body, image, and draft status. CMS changes create a project checkpoint and reset canvas undo; use Recovery history to restore content.'))
    body.append(button('Rename collection', () => askName('Rename collection', selected.name, async name => {
      const next = cms.get(); next.collections.find(collection => collection.id === selected.id)!.name = name; await applyCms(next)
    })), button('Delete collection', () => confirmAction('Delete collection?', 'This removes its entries and generated detail pages. Existing collection lists show a missing-collection message. The previous saved project remains in Recovery history.', async () => {
      const next = cms.get(); next.collections = next.collections.filter(collection => collection.id !== selected.id); await applyCms(next)
    })))
  }))
  panel.append(actions)
  const summary = element('p', `${selected.entries.filter(entry => entry.published).length} included in site · ${selected.entries.filter(entry => !entry.published).length} drafts`, 'cms-summary')
  panel.append(summary)
  for (const entry of selected.entries) {
    const row = element('div', undefined, 'item-row')
    const open = button(entry.title, () => editCmsEntry(selected.id, entry.id))
    open.className = 'item-title'
    open.append(element('small', `${entry.published ? 'Included in site' : 'Draft'} · ${entry.slug}`))
    row.append(open)
    panel.append(row)
  }
  panel.append(element('p', 'Entries included in the site generate static detail pages. This does not deploy a live website. Drafts remain in your editable project backup.', 'panel-heading'))
}
function editCmsEntry(collectionId: string, entryId?: string) {
  const collection = cms.get().collections.find(item => item.id === collectionId)
  if (!collection) throw new Error('Collection not found.')
  const existing = collection.entries.find(item => item.id === entryId)
  const body = openDialog(existing ? 'Edit CMS entry' : 'New CMS entry')
  const form = element('form')
  const title = field('Title', existing?.title || '')
  title.input.required = true
  const slug = field('URL slug', existing?.slug || '')
  slug.input.maxLength = 48; slug.input.required = true; slug.input.pattern = '[a-z0-9]+(-[a-z0-9]+)*'
  const summaryLabel = element('label', 'Summary')
  const summary = element('textarea'); summary.maxLength = 400; summary.rows = 3; summary.value = existing?.summary || ''; summaryLabel.append(summary)
  const bodyLabel = element('label', 'Body (plain text; separate paragraphs with a blank line)')
  const content = element('textarea'); content.maxLength = 20000; content.rows = 8; content.value = existing?.body || ''; bodyLabel.append(content)
  const image = field('Image URL (HTTPS, optional)', existing?.image || '')
  image.input.maxLength = 1500000
  const assetLabel = element('label', 'Or choose an imported image')
  const assetSelect = element('select')
  assetSelect.append(element('option', 'Choose an image…'))
  editor.Assets.getAll().forEach((asset, index) => { const option = element('option', `Image ${index + 1}`); option.value = asset.getSrc(); assetSelect.append(option) })
  assetSelect.onchange = () => { if (assetSelect.value && assetSelect.selectedIndex > 0) image.input.value = assetSelect.value }
  assetLabel.append(assetSelect)
  const stateLabel = element('label', undefined, 'cms-publish-state')
  const included = element('input'); included.type = 'checkbox'; included.checked = existing?.published || false
  stateLabel.append(included, document.createTextNode('Include in website (otherwise keep as draft)'))
  let slugTouched = !!existing
  slug.input.oninput = () => { slugTouched = true }
  title.input.oninput = () => { if (!slugTouched) slug.input.value = title.input.value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48).replace(/-$/, '') }
  const submit = element('button', 'Save entry', 'primary'); submit.type = 'submit'
  form.append(title.wrapper, slug.wrapper, summaryLabel, bodyLabel, image.wrapper, assetLabel, stateLabel, element('p', 'Content changes create a recovery checkpoint and reset canvas undo. Published detail content is edited here, while the shared header and footer remain editable on the canvas.'), submit)
  form.addEventListener('submit', event => {
    event.preventDefault()
    const entry: CmsEntry = { id: existing?.id || crypto.randomUUID(), title: title.input.value.trim(), slug: slug.input.value.trim(), summary: summary.value, body: content.value, image: image.input.value.trim(), published: included.checked }
    const next = cms.get()
    const target = next.collections.find(item => item.id === collectionId)!
    if (existing) target.entries = target.entries.map(item => item.id === existing.id ? entry : item)
    else target.entries.push(entry)
    submit.disabled = true
    applyCms(next).then(() => { modal.close(); notify('Content saved. Collection lists and included detail pages are up to date.') }).catch(report).finally(() => { submit.disabled = false })
  })
  body.append(form)
  if (existing) body.append(button('Delete entry', () => confirmAction('Delete CMS entry?', 'This removes the entry and its generated detail page. Restore earlier content through project Recovery history.', async () => {
    const next = cms.get(); const target = next.collections.find(item => item.id === collectionId)!; target.entries = target.entries.filter(item => item.id !== existing.id); await applyCms(next)
  })))
  title.input.focus()
}
function bindCmsControls() {
  action($('add-collection'), () => askName('New collection', 'Articles', async name => {
    const next = cms.get()
    const collection: CmsCollection = { id: crypto.randomUUID(), name, entries: [] }
    next.collections.push(collection)
    await applyCms(next)
    selectedCollectionId = collection.id
    renderCms()
  }))
  action($('edit-header'), () => { selectShared(editor, 'header'); closeMobilePanels(); togglePanel('right', true) })
  action($('edit-footer'), () => { selectShared(editor, 'footer'); closeMobilePanels(); togglePanel('right', true) })
  action($('sync-layout'), () => { ensureSharedLayout(editor); changed(); notify('Shared header and footer are present on every page.') })
}

function bindPalette() {
  const palette = createCommandPalette(() => {
    const commands: Command[] = [
      { id: 'dashboard', label: 'Open site dashboard', section: 'Workspace', keywords: 'home projects websites templates', run: async () => { await save(); location.assign('/dashboard') } },
      { id: 'save', label: 'Save site', section: 'Actions', keywords: 'backup changes', run: save },
      { id: 'preview', label: 'Preview website', section: 'Actions', run: () => $('preview').click() },
      { id: 'export-site', label: 'Export website ZIP', section: 'Actions', keywords: 'publish upload hosting download', run: () => $('export').click() },
      { id: 'export-project', label: 'Download editable project', section: 'Actions', keywords: 'backup json', run: exportProject },
      { id: 'import', label: 'Import project', section: 'Actions', run: () => $<HTMLInputElement>('import-file').click() },
      { id: 'history', label: 'Version history', section: 'Actions', keywords: 'restore recovery revisions', run: historyDialog },
      { id: 'undo', label: 'Undo', section: 'Actions', disabled: () => !editor.UndoManager.hasUndo(), run: () => editor.UndoManager.undo() },
      { id: 'redo', label: 'Redo', section: 'Actions', disabled: () => !editor.UndoManager.hasRedo(), run: () => editor.UndoManager.redo() },
      { id: 'add-page', label: 'Add a page', section: 'Pages', run: () => { showTab('pages'); $('add-page').click() } },
      { id: 'header', label: 'Edit shared header', section: 'Site', run: () => { showTab('site'); $('edit-header').click() } },
      { id: 'footer', label: 'Edit shared footer', section: 'Site', run: () => { showTab('site'); $('edit-footer').click() } },
      { id: 'style-body', label: 'Style the page body', section: 'Style', run: () => { editor.select(editor.getWrapper()); togglePanel('right', true); $('style-tab').click() } },
      { id: 'settings', label: 'Element settings', section: 'Inspector', keywords: 'attributes id title alt text', run: () => { togglePanel('right', true); $('settings-tab').click() } },
      { id: 'options', label: 'Project options and appearance', section: 'Workspace', keywords: 'light dark theme keyboard shortcuts', run: () => $('more').click() },
    ]
    for (const [tab, label] of [['blocks', 'Add elements'], ['layers', 'Navigator and layers'], ['pages', 'Pages'], ['components', 'Reusable components'], ['cms', 'Content collections'], ['assets', 'Images and assets'], ['site', 'Shared site layout']]) {
      commands.push({ id: `panel-${tab}`, label, section: 'Tools', keywords: tab, run: () => showTab(tab) })
    }
    for (const page of editor.Pages.getAll()) commands.push({ id: `page-${page.getId()}`, label: page.getName() || String(page.getId()), section: 'Open page', keywords: 'navigate', run: () => { editor.Pages.select(page); fitCanvas(); updateSelection(); closeMobilePanels() } })
    for (const device of editor.Devices.getAll()) commands.push({ id: `device-${device.id}`, label: `${device.getName()} viewport`, section: 'Responsive', keywords: 'breakpoint screen size', run: () => { editor.Devices.select(device); $<HTMLSelectElement>('device').value = device.getName() } })
    editor.StyleManager.getSectors().forEach(sector => sector.getProperties().forEach(property => {
      commands.push({ id: `style-${sector.getId()}-${property.getId()}`, label: property.getName(), section: `Style · ${sector.getName()}`, keywords: property.getId(), disabled: () => !editor.getSelected(), run: () => {
        if (['position', 'extra'].includes(sector.getId())) { document.body.dataset.mode = 'advanced'; $<HTMLSelectElement>('mode').value = 'advanced' }
        togglePanel('right', true); $('style-tab').click()
        const search = $<HTMLInputElement>('style-search'); search.value = property.getId(); search.dispatchEvent(new Event('input')); search.focus()
      } })
    }))
    return commands
  }, report)
  $('command-search').addEventListener('click', palette.open)
  let frameDocument: Document | undefined
  const listen = () => {
    const document = editor.Canvas.getDocument()
    if (!document || frameDocument === document) return
    frameDocument?.removeEventListener('keydown', palette.shortcut, true)
    document.addEventListener('keydown', palette.shortcut, true); frameDocument = document
  }
  const pageChanged = () => requestAnimationFrame(listen)
  editor.on('canvas:frame:load:body', listen)
  editor.on('page:select', pageChanged)
  editor.on('destroy', () => { palette.dispose(); frameDocument?.removeEventListener('keydown', palette.shortcut, true); editor.off('canvas:frame:load:body', listen); editor.off('page:select', pageChanged) })
}
function bindControls() {
  action($('projects'), showProjects)
  action($('rename'), () => askName('Rename website', current.name, async name => { await save(); current = { ...current, name }; changed(); await save(); $('rename').textContent = name; document.title = `${name} · Silex Vibe` }))
  action($('save'), save)
  action($('undo'), () => editor.UndoManager.undo())
  action($('redo'), () => editor.UndoManager.redo())
  action($('export'), exportSite)
  action($('duplicate'), () => editor.runCommand('tlb-clone'))
  action($('delete'), () => editor.runCommand('tlb-delete'))
  action($('move-up'), () => { const c = editor.getSelected(); if (c?.parent() && c.index() > 0) c.move(c.parent()!, { at: c.index() - 1 }) })
  action($('move-down'), () => { const c = editor.getSelected(); if (c?.parent() && c.index() < c.parent()!.components().length - 1) c.move(c.parent()!, { at: c.index() + 2 }) })
  action($('add-page'), () => askName('Add page', 'New page', name => {
    if (editor.Pages.getAll().length >= 100) throw new Error('This edition supports up to 100 pages per project.')
    const page = editor.Pages.add({ id: crypto.randomUUID(), name, component: '<main class="wrap"><h1>Your new page</h1><p>Make it your own.</p></main>' })
    syncSharedLayout(editor); editor.Pages.select(page); changed(); renderPages(); closeMobilePanels()
  }))
  action($('create-component'), () => {
    const selected = editor.getSelected()
    if (!selected || selected === editor.getWrapper()) return
    askName('Create linked component', selected.getName(), name => {
      const symbol = editor.Components.addSymbol(selected)
      symbol.set('name', name)
      changed(); renderComponents()
    })
  })
  action($('preview'), () => {
    snapshot()
    previewToken = crypto.randomUUID()
    renderPreview(editor.Pages.getAll().indexOf(editor.Pages.getSelected()!))
    preview.showModal()
  })
  action($('preview-close'), () => preview.close())
  preview.addEventListener('close', () => { previewToken = undefined; preview.querySelector('iframe')!.srcdoc = '' })
  window.addEventListener('message', event => {
    const frame = preview.querySelector('iframe')!
    if (!preview.open || event.source !== frame.contentWindow || event.origin !== 'null' || !previewToken || event.data?.token !== previewToken || event.data?.type !== 'vibe:preview:navigate') return
    const index = editor.Pages.getAll().findIndex((page, at) => pageFilename(page.getId(), at) === event.data.path)
    if (index >= 0) renderPreview(index)
    else notify('External destinations open from your exported website. Preview stays inside this project.')
  })
  action($('modal-close'), () => modal.close())
  action($('toggle-left'), () => togglePanel('left'))
  action($('toggle-right'), () => togglePanel('right'))
  action($('more'), () => {
    const body = openDialog('Website options')
    const actions = element('div', undefined, 'dialog-actions')
    actions.append(button('Export editable project', exportProject), button('Import project', () => $<HTMLInputElement>('import-file').click()), button('Recovery history', historyDialog), button('Switch light / dark theme', () => {
      const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
      setTheme(theme)
    }), button('Keyboard shortcuts', () => {
      const content = openDialog('Keyboard shortcuts')
      content.append(element('p', 'Ctrl / Cmd + K: search pages, tools and settings. Ctrl / Cmd + S: save. Ctrl / Cmd + Z: undo. Ctrl / Cmd + Shift + Z: redo. Ctrl / Cmd + C and V: copy and paste elements. Delete: remove selection. Double-click text: edit it. Escape: close a dialog. Resize panels using arrow keys on their dividers.'))
    }))
    body.append(actions, element('p', `Silex Vibe by Asensado. Based on Silex by lexoyo and Silex Labs. Free software under AGPLv3. ${store.kind === 'cloud' ? 'You are using a private cloud workspace.' : 'You are using browser-local storage.'} Direct publishing connections and live collaboration are still in development.`))
    const source = element('a', 'Upstream source and credits')
    source.href = 'https://github.com/silexlabs/Silex'; source.target = '_blank'; source.rel = 'noopener noreferrer'; body.append(source)
  })
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(btn => action(btn, () => {
    if (btn.getAttribute('aria-pressed') === 'true' && !document.body.classList.contains('left-closed')) togglePanel('left', false)
    else showTab(btn.dataset.tab!)
  }))
  action($('close-left'), () => { togglePanel('left', false); document.querySelector<HTMLButtonElement>('[data-tab][aria-pressed="true"]')?.focus() })
  action($('select-body'), () => editor.select(editor.getWrapper()))
  action($('open-navigator'), () => showTab('layers'))
  bindInspectorTabs($('right-panel'))
  bindRailKeyboard(document.querySelector<HTMLElement>('.tool-tabs')!)
  propertySearch = bindPropertySearch(editor, $<HTMLInputElement>('style-search'), $('styles'), $('style-search-status'))
  $<HTMLInputElement>('layer-search').addEventListener('input', renderLayerSearch)
  $<HTMLSelectElement>('current-page').onchange = event => {
    const page = editor.Pages.get((event.target as HTMLSelectElement).value)
    if (page) { editor.Pages.select(page); closeMobilePanels() }
  }
  $<HTMLSelectElement>('zoom').onchange = fitCanvas
  window.addEventListener('resize', fitCanvas)
  editor.on('device:select', () => { fitCanvas(); updateSelection() })
  matchMedia('(max-width:760px)').addEventListener('change', event => { if (event.matches) closeMobilePanels(); fitCanvas() })
  $<HTMLSelectElement>('device').onchange = event => editor.setDevice((event.target as HTMLSelectElement).value)
  $<HTMLSelectElement>('mode').onchange = event => { document.body.dataset.mode = (event.target as HTMLSelectElement).value; propertySearch?.refresh(); notify('The same project is used in both modes. All styles are preserved.') }
  $<HTMLInputElement>('block-search').oninput = event => {
    const query = (event.target as HTMLInputElement).value.toLowerCase().trim()
    editor.Blocks.render(editor.Blocks.getAll().filter(block => String(block.getLabel()).toLowerCase().includes(query)))
  }
  $<HTMLInputElement>('import-file').onchange = async event => {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      if (file.size > MAX_PROJECT_BYTES) throw new Error('File exceeds the 8 MiB import limit.')
      const parsed = parseProject(await file.text())
      await createProject(parsed.name, false, parsed.data)
      notify('Imported as a new website. Your existing projects are preserved.')
    } catch (error) { report(error) }
  }
  $<HTMLInputElement>('asset-upload').onchange = async event => {
    const input = event.target as HTMLInputElement
    const files = Array.from(input.files || [])
    input.value = ''
    try {
      for (const file of files) {
        if (file.size > 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('Use a PNG, JPEG, WebP or GIF smaller than 1 MiB.')
        const src = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Could not read this image.')); reader.readAsDataURL(file)
        })
        const img = new Image()
        img.src = src
        await img.decode().catch(() => { throw new Error('The selected file is not a valid image.') })
        if (img.naturalWidth * img.naturalHeight > 24000000) throw new Error('Image exceeds the 24 megapixel limit. Resize it before uploading.')
        editor.Assets.add({ src, name: file.name })
        changed()
      }
      renderAssets()
    } catch (error) { report(error) }
  }
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save().catch(report) }
  })
  window.addEventListener('beforeunload', event => { if (generation !== savedGeneration) { event.preventDefault(); event.returnValue = '' } })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save().catch(report) })
  for (const side of ['left', 'right'] as const) {
    const handle = document.querySelector<HTMLElement>(`.${side}-resize`)!
    const min = side === 'left' ? 220 : 240
    const resize = (width: number) => {
      const next = Math.max(min, Math.min(420, width))
      document.documentElement.style.setProperty(`--${side}-width`, `${next}px`)
      handle.setAttribute('aria-valuenow', String(next)); editor.refresh(); fitCanvas()
    }
    handle.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); resize(Number(handle.getAttribute('aria-valuenow')) + (event.key === 'ArrowRight' ? 16 : -16) * (side === 'left' ? 1 : -1)) }
    })
    handle.addEventListener('pointerdown', event => {
      const start = event.clientX
      const initial = Number(handle.getAttribute('aria-valuenow'))
      handle.setPointerCapture(event.pointerId)
      handle.onpointermove = move => resize(initial + (move.clientX - start) * (side === 'left' ? 1 : -1))
      const stop = () => { handle.onpointermove = null; handle.onpointerup = null; handle.onpointercancel = null }
      handle.onpointerup = stop; handle.onpointercancel = stop
    })
  }
}
async function start() {
  store = await openRepository()
  const badge = document.querySelector<HTMLElement>('.brand small')
  if (badge && store.kind === 'cloud') badge.textContent = 'Private cloud workspace'
  if (store.kind === 'cloud') document.querySelectorAll<HTMLElement>('.panel-footnote').forEach(note => { note.textContent = 'Cloud autosave runs at most every 30 seconds. Save explicitly before leaving, and download independent backups.' })
  const disposeIcons = installIcons(document.body)
  document.body.dataset.mode = 'guided'
  applyTheme()
  editor = grapesjs.init({
    container: '#gjs', height: '100%', width: 'auto', storageManager: false, telemetry: false,
    panels: { defaults: [] }, jsInHtml: false, cssIcons: '',
    parser: { optionsHtml: { allowScripts: false, allowUnsafeAttr: false, allowUnsafeAttrValue: false } },
    canvas: { allowExternalDrop: false, frameContent: '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; style-src \'unsafe-inline\'; img-src data: https:; media-src https:; font-src https:; form-action \'none\'; base-uri \'none\'"></head><body></body></html>' },
    i18n: { locale: 'en', messages: { en: { styleManager: { sectors: { general: 'Layout', dimension: 'Size', typography: 'Typography', decorations: 'Appearance', flex: 'Flex & grid', position: 'Position & overflow', extra: 'Effects' } } } } },
    deviceManager: { devices: [{ id: 'desktop', name: 'Desktop', width: '1280px', widthMedia: '0px' }, { id: 'tablet', name: 'Tablet', width: '768px', widthMedia: '991px' }, { id: 'mobile', name: 'Mobile', width: '390px', widthMedia: '767px' }, { id: 'reflow', name: 'Reflow', width: '320px', widthMedia: '375px' }] },
    blockManager: { appendTo: '#blocks', appendOnClick: (block) => { insert(block.getContent() as string); closeMobilePanels() } },
    layerManager: { appendTo: '#layers' }, traitManager: { appendTo: '#traits' },
    // Mount selectors explicitly: the engine's shallow editor also inherits appendTo.
    selectorManager: { appendTo: '' },
    styleManager: { appendTo: '#styles', sectors: [
      { id: 'general', name: 'Layout', open: true, properties: ['display', { property: 'gap', type: 'integer', units: ['px', 'rem', '%'] }] },
      { id: 'dimension', name: 'Size & spacing', open: false, properties: ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'margin', 'padding'] },
      { id: 'typography', name: 'Typography', open: false, properties: ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'color'] },
      { id: 'decorations', name: 'Appearance', open: false, properties: ['background-color', 'border', 'border-radius', 'box-shadow', 'opacity'] },
      { id: 'flex', name: 'Flex & grid', open: false, properties: ['flex-direction', 'justify-content', 'align-items', 'flex-wrap', 'flex-grow', 'order', { property: 'grid-template-columns', type: 'base' }, { property: 'grid-template-rows', type: 'base' }] },
      { id: 'position', name: 'Position & overflow', open: false, properties: ['position', 'top', 'right', 'bottom', 'left', 'z-index', 'overflow'] },
      { id: 'extra', name: 'Effects', open: false, properties: ['transform', 'transition'] },
    ] },
    assetManager: { upload: false, embedAsBase64: false, assets: [] },
    plugins: [
      (ed: Editor) => {
        // This hook runs before GrapesJS mounts any frame or imported component.
        ed.on('frame:render', (view: { el: HTMLIFrameElement }) => { view.el.setAttribute('sandbox', 'allow-same-origin'); view.el.referrerPolicy = 'no-referrer' })
      },
      basicBlocks, blocksPlugin, bodyRemap, cssProps, semanticPlugin, forms,
    ],
    pluginsOpts: { [basicBlocks.toString()]: { blocks: ['text', 'image', 'link', 'video'], category: 'Elements' }, [forms.toString()]: { blocks: ['form', 'input', 'textarea', 'select', 'button', 'label', 'checkbox', 'radio'] } },
  })
  editor.on('load', () => { $('selectors').replaceChildren(editor.Selectors.render([])); configureInspector(editor); fitCanvas(); updateSelection() })
  editor.on('destroy', () => { disposeIcons(); propertySearch?.dispose() })
  const accessibleBlocks = () => {
    document.querySelectorAll<HTMLElement>('#blocks .gjs-block').forEach(block => {
      // Use GrapesJS's own mouse sorter instead of native HTML dragging across iframes.
      // This follows Silex's existing WebKit/Tauri workaround and retains click insertion.
      if (block.getAttribute('draggable') !== 'false') block.setAttribute('draggable', 'false')
      block.setAttribute('role', 'button')
      block.tabIndex = 0
      block.setAttribute('aria-label', `Insert ${block.textContent?.trim() || 'element'}`)
    })
  }
  const blockObserver = new MutationObserver(accessibleBlocks)
  blockObserver.observe($('blocks'), { childList: true, subtree: true, attributes: true, attributeFilter: ['draggable'] })
  editor.on('page:select', () => {
    // Upstream GrapesJS #6830: a sorter must not keep a previous page's frame.
    const blocksView = (editor.BlockManager as any).blocksView
    if (blocksView) blocksView.sorter = undefined
  })
  $('blocks').addEventListener('keydown', event => {
    const block = (event.target as HTMLElement).closest<HTMLElement>('.gjs-block')
    if (block && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); block.click() }
  })
  editor.on('destroy', () => blockObserver.disconnect())
  sections.forEach(section => editor.Blocks.add(section.id, section))
  editor.Blocks.add('heading', { label: 'Heading', category: 'Elements', content: '<h2>Your heading</h2>' })
  editor.Blocks.add('divider', { label: 'Divider', category: 'Elements', content: '<hr>' })
  editor.Blocks.add('list', { label: 'List', category: 'Elements', content: '<ul><li>First item</li><li>Second item</li></ul>' })
  const blockIcons: Record<string, IconName> = { text: 'text', heading: 'heading', image: 'image', video: 'video', link: 'link', container: 'square', divider: 'section', list: 'list', navigation: 'list', hero: 'section', cards: 'grid', footer: 'section' }
  editor.Blocks.getAll().forEach(block => block.set('media', iconMarkup(blockIcons[block.getId()] || 'form')))
  editor.on('update', changed)
  editor.on('component:selected component:deselected undo redo', updateSelection)
  editor.on('page:select', renderPages)
  editor.on('asset:add asset:remove', renderAssets)
  let layerRefresh: ReturnType<typeof setTimeout>
  editor.on('component:add component:remove component:update', () => {
    if ($<HTMLInputElement>('layer-search').value) { clearTimeout(layerRefresh); layerRefresh = setTimeout(renderLayerSearch, 80) }
  })
  editor.on('destroy', () => clearTimeout(layerRefresh))
  cms = new LocalCms(editor)
  editor.on('vibe:cms:change', () => { changed(); renderPages(); renderCms() })
  bindControls()
  bindPalette()
  bindCmsControls()
  const parameters = new URL(location.href).searchParams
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
  }
  else {
    const template = isTemplateId(requestedTemplate) ? requestedTemplate : 'studio'
    current = await store.save({ id: crypto.randomUUID(), name: templateCatalog.find(item => item.id === template)!.defaultName, revision: 0, updatedAt: '', data: createTemplate(template, editor.Parser.parseCss(baseCss)) }, 0)
    await openProject(current)
  }
  if (isTemplateId(requestedTemplate) && records.length && !requestedProject) {
    await createProject(requestedTemplate === 'blank' ? 'Untitled website' : 'My website', false, createTemplate(requestedTemplate, editor.Parser.parseCss(baseCss)))
  }
  history.replaceState(null, '', `/editor?project=${encodeURIComponent(current.id)}`)
  await save()
  if (matchMedia('(max-width:760px)').matches) { editor.setDevice('Mobile'); $<HTMLSelectElement>('device').value = 'Mobile' }
  fitCanvas()
  closeMobilePanels()
  if (matchMedia('(min-width:761px) and (max-width:1100px)').matches) togglePanel('left', false)
  updateSelection()
  // Reject dangerous URLs entered through ordinary trait controls as well as imports.
  editor.on('component:update:attributes', (component: Component) => {
    const attributes = component.getAttributes()
    for (const [name, value] of Object.entries(attributes)) {
      if (/^on/i.test(name) || name.toLowerCase() === 'srcdoc' || (['href', 'src', 'action', 'formaction'].includes(name.toLowerCase()) && !safeUrl(String(value)))) {
        component.removeAttributes(name)
        notify('Unsafe attribute removed. Use an HTTPS URL or a relative page link.')
      }
    }
  })
  status(store.savedLabel)
}
start().catch(error => { status('Could not open workspace'); report(error) })
