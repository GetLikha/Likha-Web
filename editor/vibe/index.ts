// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import './styles.scss'
import './ui/workspace.scss'
import './ui/command-palette.scss'
import './ui/context-menu.scss'
import './ui/simple-mode.scss'
import './ui/motion.scss'
import './ui/onboarding-tour.scss'
import { applyTheme, setTheme } from './ui/theme'
import { animateViewportSwitch, applyMotionPreference, captureViewportSnapshot, installPageTransitions, readMotionPreference, RectSnapshot, setMotionPreference, triggerMotionClass } from './ui/motion'
import { createOnboardingTour, shouldAutoStartTour } from './ui/onboarding-tour'
import { iconMarkup, installIcons, IconName } from './ui/icons'
import { bindInspectorTabs, bindPropertySearch, bindRailKeyboard, configureInspector } from './ui/inspector'
import { Command, createCommandPalette } from './ui/command-palette'
import { attachContextMenuAndShortcuts, wrapInContainer } from './ui/context-menu'
import { syncStatePreview } from './ui/state-preview'
import { applyRailLabelsForMode, createSimpleModeController, EditorMode, parseEditorMode, readSavedMode, saveEditorMode } from './ui/simple-mode'
import { BUILTIN_DEVICES, BreakpointManager, renderDeviceSelect } from './breakpoints'
import { duplicatePage, resolvePageFilename, updatePageSettings } from './page-settings'
import { addRemoteImageAsset, findAssetUsage, formatAssetUsageSummary } from './asset-manager'
import { DesignTokenManager, TokenKind } from './design-tokens'
import { deleteUserComponent, detachComponentInstance, isDetachableInstance, listUserComponents, renameComponent } from './components-manager'
import { getElementInteraction, htmlUsesInteractiveRuntime, setElementInteraction, syncInteractionsCanvasCss } from './interactions'
import { CustomCssManager } from './custom-css'
import { BUILTIN_CSS_PLUGINS, CssPluginManager, parseCssPluginFile, validateCssPlugin } from './css-plugins'
import { buildSafeEmbedHtml, DEFAULT_EMBED_SANDBOX, EMBED_PROVIDER_PRESETS, parseEmbedInput, safeEmbedSandbox, safeEmbedUrl, sanitizeCustomHtml } from './custom-html'
import { M2_SITE_BLOCKS } from './site-blocks'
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
import { MAX_PROJECT_BYTES, parseProject, safeUrl, serializeProject, validateProject } from './project-format'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
let store: ProjectRepository
let editor: Editor
let cms: LocalCms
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
let noticeTimer: ReturnType<typeof setTimeout>
let propertySearch: ReturnType<typeof bindPropertySearch> | undefined
let simpleMode: ReturnType<typeof createSimpleModeController> | undefined
let onboardingTour: ReturnType<typeof createOnboardingTour> | undefined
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
  download(`${current.name.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80)}.likha.json`, serializeProject(current.name, editor.getProjectData()), 'application/json')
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
    // Repair any legacy rules accidentally saved with @media (max-width: 0px) from the old desktop widthMedia: '0px' config.
    editor.Css.getAll().forEach(rule => {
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
    renderPages(); renderComponents(); renderAssets(); renderCms(); renderTokens(); renderCssPlugins(); updateSelection()
    modal.close()
    document.title = `${project.name} · Likha Web`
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
    title.append(element('small', `${page.get('vibeCmsEntryId') ? 'CMS · ' : ''}${resolvePageFilename(page, index)}`))
    row.append(title, button('Edit', () => {
      const body = openDialog('Page settings')
      if (page.get('vibeCmsEntryId')) {
        body.append(element('p', 'This page is generated from a CMS entry. Edit the source entry to change its title, content, or draft status.'), button('Edit CMS entry', () => editCmsEntry(String(page.get('vibeCmsCollectionId')), String(page.get('vibeCmsEntryId')))))
        return
      }
      const isFirst = index === 0
      const nameField = field('Page name', page.getName())
      const slugField = field('URL slug (optional, e.g. about-us)', String(page.get('slug') || ''))
      slugField.input.maxLength = 64
      slugField.input.disabled = isFirst
      const seoField = field('Search title (SEO)', String(page.get('seoTitle') || page.getName()))
      const descLabel = element('label', 'Meta description (SEO)')
      const descInput = element('textarea')
      descInput.rows = 3; descInput.maxLength = 320; descInput.value = String(page.get('seoDescription') || '')
      descLabel.append(descInput)
      const noindexLabel = element('label', undefined, 'dialog-checkbox')
      const noindexInput = element('input'); noindexInput.type = 'checkbox'; noindexInput.checked = Boolean(page.get('seoNoindex'))
      noindexLabel.append(noindexInput, document.createTextNode('Hide from search engines (noindex)'))
      const notFoundLabel = element('label', undefined, 'dialog-checkbox')
      const notFoundInput = element('input'); notFoundInput.type = 'checkbox'; notFoundInput.checked = Boolean(page.get('is404'))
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
        button('Save settings', () => {
          updatePageSettings(editor, page, {
            name: nameField.input.value,
            slug: slugField.input.value,
            seoTitle: seoField.input.value,
            seoDescription: descInput.value,
            seoNoindex: noindexInput.checked,
            is404: notFoundInput.checked,
          })
          changed(); renderPages(); modal.close()
        }, true),
      )
      const extraActions = element('div', undefined, 'dialog-actions')
      extraActions.append(button('Duplicate page', () => {
        const copy = duplicatePage(editor, page)
        syncSharedLayout(editor); editor.Pages.select(copy); changed(); renderPages(); modal.close()
      }))
      if (editor.Pages.getAll().length > 1) {
        extraActions.append(button('Delete page', () => confirmAction('Delete page?', 'This removes the page from the project. Earlier saved revisions are available in History.', () => { editor.Pages.remove(page); changed(); renderPages() })))
      }
      body.append(extraActions)
    }))
    $('pages-list').append(row)
  })
}
function renderComponents() {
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
      button('Insert', () => {
        const instance = editor.Components.addSymbol(item.symbol)
        editor.getWrapper()!.append(instance)
        editor.select(instance)
        changed(); renderComponents(); closeMobilePanels()
      }),
      button('Rename', () => askName('Rename component', item.name, name => {
        renameComponent(item.symbol, name)
        changed(); renderComponents()
      })),
      button('Delete', () => confirmAction(
        'Delete component definition?',
        item.instanceCount > 0
          ? `“${item.name}” has ${item.instanceCount} instance(s). Existing content stays on your pages, unlinked.`
          : `Remove “${item.name}” from reusable components?`,
        () => { deleteUserComponent(editor, item.symbol); changed(); renderComponents(); updateSelection() },
      )),
    )
    card.append(actions)
    list.append(card)
  })
}
function renderTokens() {
  const list = $('tokens-list')
  if (!list || !tokens) return
  list.replaceChildren()
  tokens.list().forEach(token => {
    const row = element('div', undefined, 'token-row')
    const meta = element('div', undefined, 'token-meta')
    meta.append(element('strong', token.label), element('code', `var(${token.name})`))
    const del = button('×', () => { tokens.remove(token.name); changed(); renderTokens() })
    del.setAttribute('aria-label', `Delete ${token.label}`)
    del.style.minHeight = '28px'; del.style.padding = '2px 8px'
    const valRow = element('div', undefined, 'token-value-row')
    const textInput = element('input')
    textInput.type = 'text'; textInput.value = token.value; textInput.maxLength = 160
    textInput.setAttribute('aria-label', `${token.label} value`)
    if (token.kind === 'color') {
      const picker = element('input')
      picker.type = 'color'
      picker.value = /^#[0-9a-f]{6}$/i.test(token.value) ? token.value : '#0038a8'
      picker.setAttribute('aria-label', `${token.label} color picker`)
      picker.oninput = () => {
        textInput.value = picker.value
        tokens.upsert({ ...token, value: picker.value })
        changed()
      }
      valRow.append(picker)
    }
    textInput.onchange = () => {
      try {
        tokens.upsert({ ...token, value: textInput.value })
        changed(); renderTokens()
      } catch (error) { report(error); textInput.value = token.value }
    }
    const applyBtn = button('Apply', () => {
      const selected = editor.getSelected()
      if (!selected) { notify('Select an element on the canvas first.'); return }
      const prop = token.kind === 'color' ? 'background-color' : token.kind === 'font' ? 'font-family' : token.name.includes('radius') ? 'border-radius' : 'padding'
      selected.addStyle({ [prop]: `var(${token.name})` })
      changed()
      notify(`Applied var(${token.name}) to ${prop}.`)
    })
    valRow.append(textInput, applyBtn)
    row.append(meta, del, valRow)
    list.append(row)
  })
  simpleMode?.render()
}
function renderCssPlugins() {
  const list = $('plugins-list')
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
      button(plugin.enabled ? 'Disable' : 'Enable', () => {
        cssPlugins.toggle(plugin.id)
        changed(); renderCssPlugins()
      }),
      button('Export', () => {
        download(`${plugin.id}.likha-plugin.json`, JSON.stringify(plugin, null, 2), 'application/json')
      }),
      button('Remove', () => {
        cssPlugins.remove(plugin.id)
        changed(); renderCssPlugins()
      }),
    )
    row.append(actions)
    list.append(row)
  })
}
function manageCssPluginsDialog() {
  const body = openDialog('CSS plugins')
  body.append(element('p', 'Enable curated CSS packs, import any .css or .likha-plugin.json file, or create your own reusable CSS plugin.'))
  const installedIds = new Set(cssPlugins.list().map(p => p.id))
  BUILTIN_CSS_PLUGINS.forEach(preset => {
    const row = element('div', undefined, 'breakpoint-row')
    const info = element('div')
    info.append(element('strong', preset.name), element('small', preset.description))
    const already = installedIds.has(preset.id)
    row.append(info, button(already ? 'Installed' : 'Install', () => {
      cssPlugins.install({ ...preset, enabled: true })
      changed(); renderCssPlugins(); manageCssPluginsDialog()
      notify(`Installed CSS plugin “${preset.name}”.`)
    }, !already))
    body.append(row)
  })
  const form = element('form')
  form.style.marginTop = '16px'
  const nameField = field('Create custom CSS plugin (name)', '')
  nameField.input.maxLength = 64; nameField.input.required = true
  const descField = field('Short description (optional)', '')
  descField.input.maxLength = 200
  const cssLabel = element('label', 'Plugin CSS (up to 64 KiB)')
  const cssArea = element('textarea')
  cssArea.rows = 6; cssArea.maxLength = 65536; cssArea.required = true
  cssArea.placeholder = '.my-badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #0038a8; color: #fff; }'
  cssArea.style.fontFamily = 'ui-monospace, monospace'; cssArea.style.fontSize = '12px'
  cssLabel.append(cssArea)
  const submit = element('button', 'Install custom plugin', 'primary'); submit.type = 'submit'
  form.append(nameField.wrapper, descField.wrapper, cssLabel, submit)
  form.addEventListener('submit', event => {
    event.preventDefault()
    try {
      const created = validateCssPlugin({ name: nameField.input.value, description: descField.input.value, css: cssArea.value, enabled: true })
      cssPlugins.install(created)
      changed(); renderCssPlugins(); modal.close()
      notify(`Installed custom CSS plugin “${created.name}”.`)
    } catch (error) { report(error) }
  })
  body.append(form)
}
function editCustomCssDialog() {
  const body = openDialog('Site custom CSS')
  body.append(element('p', 'Add optional CSS rules applied to every page and export. Scripts, @import, and javascript: URLs are blocked.'))
  const form = element('form')
  const area = element('textarea')
  area.rows = 12; area.maxLength = 32768; area.value = customCss.get()
  area.placeholder = '/* Example */\n.hero h1 { text-wrap: balance; }'
  area.style.fontFamily = 'ui-monospace, monospace'
  area.style.fontSize = '12px'
  const submit = element('button', 'Save custom CSS', 'primary'); submit.type = 'submit'
  form.append(area, submit)
  form.addEventListener('submit', event => {
    event.preventDefault()
    try {
      customCss.set(area.value)
      changed(); modal.close()
      notify('Custom CSS saved.')
    } catch (error) { report(error) }
  })
  body.append(form)
  area.focus()
}
function insertEmbedDialog() {
  const body = openDialog('Embed map, form, or widget')
  body.append(element('p', 'Embed Google Maps, Google Forms, Calendly/Cal.com bookings, YouTube/Vimeo, or HTTPS widgets like Bawkbox. All embeds run in a sandboxed HTTPS iframe with automatic least-privilege CSP on export.'))
  const form = element('form')
  const presetLabel = element('label', 'Provider preset')
  const presetSelect = element('select')
  EMBED_PROVIDER_PRESETS.forEach(p => {
    const opt = element('option', p.name); opt.value = p.id; presetSelect.append(opt)
  })
  presetLabel.append(presetSelect)
  const hint = element('p', EMBED_PROVIDER_PRESETS[0].hint)
  const codeLabel = element('label', 'Paste HTTPS embed URL or <iframe> HTML')
  const area = element('textarea')
  area.rows = 4; area.maxLength = 32768; area.required = true
  area.placeholder = EMBED_PROVIDER_PRESETS[0].placeholder
  area.style.fontFamily = 'ui-monospace, monospace'; area.style.fontSize = '12px'
  codeLabel.append(area)
  const titleField = field('Accessible title (optional)', '')
  titleField.input.maxLength = 120
  const heightField = field('Height in pixels (120–2400)', String(EMBED_PROVIDER_PRESETS[0].defaultHeight))
  heightField.input.type = 'number'; heightField.input.min = '120'; heightField.input.max = '2400'
  presetSelect.onchange = () => {
    const preset = EMBED_PROVIDER_PRESETS.find(p => p.id === presetSelect.value) || EMBED_PROVIDER_PRESETS[0]
    hint.textContent = preset.hint
    area.placeholder = preset.placeholder
    heightField.input.value = String(preset.defaultHeight)
  }
  const submit = element('button', 'Insert embed', 'primary'); submit.type = 'submit'
  form.append(presetLabel, hint, codeLabel, titleField.wrapper, heightField.wrapper, submit)
  form.addEventListener('submit', event => {
    event.preventDefault()
    try {
      const parsed = parseEmbedInput(area.value, {
        title: titleField.input.value,
        height: Number(heightField.input.value) || undefined,
      })
      insert(buildSafeEmbedHtml(parsed))
      changed(); modal.close(); closeMobilePanels()
      notify(parsed.strippedScripts
        ? `${parsed.provider} embed added. Inline <script> tags were stripped for security.`
        : `${parsed.provider} embed added. Preview or export to view it live.`)
    } catch (error) { report(error) }
  })
  body.append(form)
  area.focus()
}
function insertCustomHtmlDialog() {
  const body = openDialog('Insert custom HTML')
  body.append(element('p', 'Paste clean HTML markup (tables, badges, accordions, forms, or HTTPS iframe embeds, up to 32 KiB). Scripts, inline event handlers, and unsafe URLs are automatically stripped.'))
  const form = element('form')
  const area = element('textarea')
  area.rows = 10; area.maxLength = 32768; area.required = true
  area.placeholder = '<div style="padding:16px;border-radius:12px;background:#f8fafc;">\n  <h3>Store Hours</h3>\n  <p>Mon–Sun: 7am – 6pm</p>\n</div>'
  area.style.fontFamily = 'ui-monospace, monospace'; area.style.fontSize = '12px'
  const submit = element('button', 'Insert sanitized HTML', 'primary'); submit.type = 'submit'
  form.append(area, submit)
  form.addEventListener('submit', event => {
    event.preventDefault()
    try {
      const result = sanitizeCustomHtml(area.value)
      insert(result.html)
      changed(); modal.close(); closeMobilePanels()
      notify(result.strippedUnsafe
        ? 'Custom HTML inserted. Unsafe scripts or attributes were removed for security.'
        : 'Custom HTML inserted.')
    } catch (error) { report(error) }
  })
  body.append(form)
  area.focus()
}
function renderAssets() {
  const list = $('assets-list')
  list.replaceChildren()
  const assets = editor.Assets.getAll()
  if (!assets.length) {
    list.append(element('p', 'No images in this project yet. Upload files or add an HTTPS image URL.', 'panel-heading'))
    return
  }
  assets.forEach((asset, index) => {
    const src = asset.getSrc()
    const name = String(asset.get('name') || `Image ${index + 1}`)
    const usage = findAssetUsage(editor, src)
    const card = element('div', undefined, 'asset-card')
    const img = element('img'); img.src = src; img.alt = ''
    const meta = element('div', undefined, 'asset-meta')
    meta.append(element('strong', name), element('small', formatAssetUsageSummary(usage)))
    const actions = element('div', undefined, 'asset-actions')
    const selectedIsImage = Boolean(editor.getSelected()?.is('image'))
    actions.append(
      button(selectedIsImage ? 'Replace' : 'Insert', () => {
        const selected = editor.getSelected()
        if (selected?.is('image')) selected.set('src', src)
        else insert({ type: 'image', src, attributes: { alt: name } })
        changed()
        renderAssets()
        closeMobilePanels()
      }),
      button('Delete', () => {
        const currentUsage = findAssetUsage(editor, src)
        const removeNow = () => {
          editor.Assets.remove(asset)
          changed()
          renderAssets()
        }
        if (currentUsage.count > 0) {
          confirmAction(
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
let fitFrame: number | undefined
let pendingViewportRect: RectSnapshot | null = null
function fitCanvas(onSettled?: () => void) {
  if (!editor) return
  const runFit = () => {
    const zoom = $<HTMLSelectElement>('zoom').value
    editor.refresh()
    editor.Canvas.setCoords(0, 0)
    editor.Canvas.fitViewport({ ignoreHeight: true, gap: 16, zoom: value => zoom === 'fit' ? Math.min(100, Math.max(10, value)) : Number(zoom) })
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
function togglePanel(side: 'left' | 'right', open?: boolean) {
  const wasClosed = document.body.classList.contains(`${side}-closed`)
  const isOpen = open ?? wasClosed
  if (isOpen && matchMedia('(max-width:760px)').matches) {
    const other = side === 'left' ? 'right' : 'left'
    document.body.classList.add(`${other}-closed`)
    $(`toggle-${other}`).setAttribute('aria-expanded', 'false')
  }
  document.body.classList.toggle(`${side}-closed`, !isOpen)
  $(`toggle-${side}`).setAttribute('aria-expanded', String(isOpen))
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(button => button.setAttribute('aria-expanded', String(button.getAttribute('aria-pressed') === 'true' && !document.body.classList.contains('left-closed'))))
  if (isOpen && wasClosed) {
    triggerMotionClass($(side === 'left' ? 'left-panel' : 'right-panel'), 'likha-panel-enter', 260)
  }
  if (editor) {
    editor.refresh()
    fitCanvas()
  }
}
function updateSelection() {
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
  $('selection-help').textContent = editor.Pages.getSelected()?.get('vibeCmsEntryId') ? 'CMS detail page. Edit its content in CMS; the header and footer remain shared.' : selected ? 'Edit styles below. Right-click elements for quick actions. Double-click text to write.' : 'Click the canvas or choose a layer.'
  $<HTMLButtonElement>('duplicate').disabled = !editable || selected?.get('copyable') === false
  $<HTMLButtonElement>('wrap-container').disabled = !editable || selected?.get('draggable') === false || selected?.get('removable') === false
  $<HTMLButtonElement>('detach-component').disabled = !isDetachableInstance(editor, selected)
  $<HTMLButtonElement>('delete').disabled = !editable || selected?.get('removable') === false
  const inter = getElementInteraction(selected)
  $<HTMLSelectElement>('interaction-hover').value = inter.hover
  $<HTMLSelectElement>('interaction-entrance').value = inter.entrance
  $<HTMLSelectElement>('interaction-motion').value = inter.motion
  $<HTMLSelectElement>('interaction-speed').value = inter.speed
  ;['interaction-hover', 'interaction-entrance', 'interaction-motion', 'interaction-speed'].forEach(id => { $<HTMLSelectElement>(id).disabled = !editable })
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
  if (tab === 'site') { renderTokens(); renderCssPlugins() }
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
  const paths = editor.Pages.getAll().map((page, at) => resolvePageFilename(page, at))
  const html = pageOutput(index)
  const needsMotion = htmlUsesInteractiveRuntime(html)
  const scriptSrc = needsMotion ? `${location.origin}/vibe-preview.js ${location.origin}/likha-motion.js` : `${location.origin}/vibe-preview.js`
  const csp = `default-src 'none'; script-src ${scriptSrc}; style-src 'unsafe-inline'; img-src data: https:; media-src https:; font-src https:; form-action 'none'; base-uri 'none'`
  const navigation = `<script src="${location.origin}/vibe-preview.js" data-token="${previewToken}" data-pages="${encodeURIComponent(JSON.stringify(paths))}" data-page="${paths[index]}"></script>${needsMotion ? `<script defer src="${location.origin}/likha-motion.js"></script>` : ''}`
  frame.srcdoc = html.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`).replace('</body>', `${navigation}</body>`)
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

function manageBreakpointsDialog() {
  const body = openDialog('Custom breakpoints')
  body.append(element('p', 'Built-in viewports (Desktop 1280, Tablet 768, Mobile 390, Reflow 320) are always available. Add up to 8 custom breakpoints for this project.'))
  const existing = breakpoints.list()
  if (existing.length) {
    existing.forEach(bp => {
      const row = element('div', undefined, 'breakpoint-row')
      const info = element('div')
      info.append(element('strong', bp.name), element('small', `Preview ${bp.width}px · ${bp.widthMedia > 0 ? `@media (max-width: ${bp.widthMedia}px)` : 'Base styles'}`))
      row.append(info, button('Remove', () => {
        breakpoints.remove(bp.id)
        renderDeviceSelect($<HTMLSelectElement>('device'), editor)
        changed()
        fitCanvas()
        updateSelection()
        manageBreakpointsDialog()
      }))
      body.append(row)
    })
  }
  const form = element('form')
  const nameField = field('Breakpoint name (e.g. Laptop)', '')
  nameField.input.maxLength = 32; nameField.input.required = true
  const widthField = field('Preview width (240–2560 px)', '1024')
  widthField.input.type = 'number'; widthField.input.min = '240'; widthField.input.max = '2560'; widthField.input.required = true
  const mediaField = field('Media query max-width (0 for base styles, or 240–2560 px)', '1024')
  mediaField.input.type = 'number'; mediaField.input.min = '0'; mediaField.input.max = '2560'; mediaField.input.required = true
  const submit = element('button', 'Add breakpoint', 'primary'); submit.type = 'submit'
  form.append(nameField.wrapper, widthField.wrapper, mediaField.wrapper, submit)
  form.addEventListener('submit', event => {
    event.preventDefault()
    try {
      const created = breakpoints.add({ name: nameField.input.value, width: Number(widthField.input.value), widthMedia: Number(mediaField.input.value) })
      editor.Devices.select(created.id)
      renderDeviceSelect($<HTMLSelectElement>('device'), editor)
      changed()
      fitCanvas()
      updateSelection()
      modal.close()
      notify(`Added breakpoint “${created.name}”.`)
    } catch (error) { report(error) }
  })
  body.append(form)
}
function applyEditorMode(next: EditorMode, options: { announce?: boolean; persist?: boolean } = {}) {
  const prev = document.body.dataset.mode as EditorMode | undefined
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
    triggerMotionClass(document.querySelector<HTMLElement>('.workspace'), 'likha-mode-pop', 320)
  }
  requestAnimationFrame(() => { editor?.refresh(); fitCanvas() })
  if (options.announce) {
    const messages: Record<EditorMode, string> = {
      simple: 'Simple mode (Canva-style) active. All styles and features stay synced across modes.',
      guided: 'Guided mode active. All styles and features stay synced across modes.',
      advanced: 'Advanced mode active. Full CSS controls unlocked.',
    }
    notify(messages[next])
  }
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
      { id: 'breakpoints', label: 'Manage custom breakpoints', section: 'Responsive', keywords: 'device screen media query width', run: manageBreakpointsDialog },
      { id: 'custom-css', label: 'Edit site custom CSS', section: 'Style', keywords: 'stylesheet rules variables tokens', run: editCustomCssDialog },
      { id: 'insert-embed', label: 'Embed map, form, booking, or video', section: 'Actions', keywords: 'google maps forms calendly cal youtube vimeo bawkbox iframe widget', run: insertEmbedDialog },
      { id: 'insert-html', label: 'Insert custom HTML', section: 'Actions', keywords: 'code snippet embed widget markup', run: insertCustomHtmlDialog },
      { id: 'css-plugins', label: 'Manage CSS plugins', section: 'Style', keywords: 'extensions stylesheets glassmorphism brutalist import', run: manageCssPluginsDialog },
      { id: 'add-page', label: 'Add a page', section: 'Pages', run: () => { showTab('pages'); $('add-page').click() } },
      { id: 'header', label: 'Edit shared header', section: 'Site', run: () => { showTab('site'); $('edit-header').click() } },
      { id: 'footer', label: 'Edit shared footer', section: 'Site', run: () => { showTab('site'); $('edit-footer').click() } },
      { id: 'style-body', label: 'Style the page body', section: 'Style', run: () => { editor.select(editor.getWrapper()); togglePanel('right', true); $('style-tab').click() } },
      { id: 'settings', label: 'Element settings', section: 'Inspector', keywords: 'attributes id title alt text', run: () => { togglePanel('right', true); $('settings-tab').click() } },
      { id: 'mode-simple', label: 'Switch to Simple mode (Canva-style)', section: 'Workspace', keywords: 'canva easy beginner studio', run: () => applyEditorMode('simple', { announce: true }) },
      { id: 'mode-guided', label: 'Switch to Guided mode', section: 'Workspace', keywords: 'webflow inspector standard', run: () => applyEditorMode('guided', { announce: true }) },
      { id: 'mode-advanced', label: 'Switch to Advanced mode', section: 'Workspace', keywords: 'css full pro expert', run: () => applyEditorMode('advanced', { announce: true }) },
      { id: 'replay-tour', label: 'Replay guided editor tour', section: 'Workspace', keywords: 'tutorial onboarding walkthrough help', run: () => onboardingTour?.start(0) },
      { id: 'options', label: 'Project options and appearance', section: 'Workspace', keywords: 'light dark theme keyboard shortcuts', run: () => $('more').click() },
    ]
    for (const [tab, label] of [['blocks', 'Add elements'], ['layers', 'Navigator and layers'], ['pages', 'Pages'], ['components', 'Reusable components'], ['cms', 'Content collections'], ['assets', 'Images and assets'], ['site', 'Shared site layout']]) {
      commands.push({ id: `panel-${tab}`, label, section: 'Tools', keywords: tab, run: () => showTab(tab) })
    }
    for (const page of editor.Pages.getAll()) commands.push({ id: `page-${page.getId()}`, label: page.getName() || String(page.getId()), section: 'Open page', keywords: 'navigate', run: () => { editor.Pages.select(page); fitCanvas(); updateSelection(); closeMobilePanels() } })
    for (const device of editor.Devices.getAll()) commands.push({ id: `device-${device.id}`, label: `${device.getName()} viewport`, section: 'Responsive', keywords: 'breakpoint screen size', run: () => { editor.Devices.select(device); $<HTMLSelectElement>('device').value = String(device.id) } })
    editor.StyleManager.getSectors().forEach(sector => sector.getProperties().forEach(property => {
      commands.push({ id: `style-${sector.getId()}-${property.getId()}`, label: property.getName(), section: `Style · ${sector.getName()}`, keywords: property.getId(), disabled: () => !editor.getSelected(), run: () => {
        if (['position', 'extra'].includes(sector.getId())) applyEditorMode('advanced', { announce: false })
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
  action($('rename'), () => askName('Rename website', current.name, async name => { await save(); current = { ...current, name }; changed(); await save(); $('rename').textContent = name; document.title = `${name} · Likha Web` }))
  action($('save'), save)
  action($('undo'), () => editor.UndoManager.undo())
  action($('redo'), () => editor.UndoManager.redo())
  action($('export'), exportSite)
  action($('duplicate'), () => editor.runCommand('tlb-clone'))
  action($('wrap-container'), () => { if (wrapInContainer(editor)) changed() })
  action($('detach-component'), () => { if (detachComponentInstance(editor)) { changed(); renderComponents(); updateSelection(); notify('Component instance unlinked.') } })
  action($('delete'), () => editor.runCommand('tlb-delete'))
  action($('manage-breakpoints'), manageBreakpointsDialog)
  action($('manage-css-plugins'), manageCssPluginsDialog)
  action($('import-css-plugin'), () => $<HTMLInputElement>('plugin-import-file').click())
  action($('edit-custom-css'), editCustomCssDialog)
  action($('insert-embed'), insertEmbedDialog)
  action($('quick-insert-embed'), insertEmbedDialog)
  action($('insert-custom-html'), insertCustomHtmlDialog)
  action($('quick-insert-html'), insertCustomHtmlDialog)
  $<HTMLInputElement>('plugin-import-file').onchange = async event => {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      if (file.size > 128 * 1024) throw new Error('Plugin file exceeds the 128 KiB limit.')
      const plugin = parseCssPluginFile(file.name, await file.text())
      cssPlugins.install(plugin)
      changed(); renderCssPlugins()
      notify(`Imported CSS plugin “${plugin.name}”.`)
    } catch (error) { report(error) }
  }
  action($('add-token'), () => {
    const body = openDialog('Add design token')
    const form = element('form')
    const nameField = field('Token name (e.g. brand-gold)', '')
    nameField.input.maxLength = 40; nameField.input.required = true
    const labelField = field('Display label', '')
    labelField.input.maxLength = 48
    const kindLabel = element('label', 'Type')
    const kindSelect = element('select')
    ;[['color', 'Color'], ['font', 'Font family'], ['size', 'Size / spacing']].forEach(([val, text]) => {
      const opt = element('option', text); opt.value = val; kindSelect.append(opt)
    })
    kindLabel.append(kindSelect)
    const valueField = field('CSS value (e.g. #fbd116 or 16px)', '')
    valueField.input.maxLength = 160; valueField.input.required = true
    const submit = element('button', 'Save token', 'primary'); submit.type = 'submit'
    form.append(nameField.wrapper, labelField.wrapper, kindLabel, valueField.wrapper, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        const created = tokens.upsert({ name: nameField.input.value, label: labelField.input.value || undefined, kind: kindSelect.value as TokenKind, value: valueField.input.value })
        changed(); renderTokens(); modal.close()
        notify(`Saved token ${created.name}.`)
      } catch (error) { report(error) }
    })
    body.append(form)
    nameField.input.focus()
  })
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
  action($('asset-url'), () => {
    const body = openDialog('Add HTTPS image URL')
    body.append(element('p', 'Remote images stay hosted on that third-party server. Visitors’ browsers will request them directly when your site is published.'))
    const form = element('form')
    const urlField = field('Image URL (https://…)', '')
    urlField.input.type = 'url'; urlField.input.maxLength = 1000; urlField.input.required = true
    const nameField = field('Label (optional)', '')
    const submit = element('button', 'Add to library', 'primary'); submit.type = 'submit'
    form.append(urlField.wrapper, nameField.wrapper, submit)
    form.addEventListener('submit', event => {
      event.preventDefault()
      try {
        addRemoteImageAsset(editor, urlField.input.value, nameField.input.value)
        changed(); renderAssets(); modal.close()
        notify('Remote image added to your asset library.')
      } catch (error) { report(error) }
    })
    body.append(form)
    urlField.input.focus()
  })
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
    const index = editor.Pages.getAll().findIndex((page, at) => resolvePageFilename(page, at) === event.data.path)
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
    }), button(`Motion: ${readMotionPreference() === 'reduced' ? 'Reduced' : 'Smooth'}`, () => {
      const next = readMotionPreference() === 'reduced' ? 'auto' : 'reduced'
      setMotionPreference(next)
      modal.close()
      notify(next === 'reduced' ? 'Reduced motion enabled for lower-power performance.' : 'Smooth animations enabled.')
    }), button('Replay guided tour', () => {
      modal.close()
      onboardingTour?.start(0)
    }), button('Keyboard shortcuts', () => {
      const content = openDialog('Keyboard shortcuts')
      content.append(element('p', 'Ctrl / Cmd + K: search pages, tools and settings. Ctrl / Cmd + S: save. Ctrl / Cmd + Z: undo. Ctrl / Cmd + Shift + Z or Y: redo. Ctrl / Cmd + C, X, V: copy, cut and paste elements. Ctrl / Cmd + D: duplicate. Delete / Backspace: remove selection. Right-click canvas: element context menu. Escape: select parent or close dialog. Double-click text: edit inline. Arrow keys on panel dividers: resize panels.'))
    }))
    body.append(actions, element('p', `Likha Web — part of the Likha online presence suite (getlikha.com). Based on Silex by lexoyo and Silex Labs. Free software under AGPLv3. ${store.kind === 'cloud' ? 'You are using a private cloud workspace.' : 'You are using browser-local storage.'} Direct publishing connections and live collaboration are still in development.`))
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
    const next = (event.target as HTMLSelectElement).value
    editor.Selectors.setState(next)
    requestAnimationFrame(() => { updateSelection(); syncStatePreview(editor) })
  }
  $<HTMLSelectElement>('mode').onchange = event => applyEditorMode(parseEditorMode((event.target as HTMLSelectElement).value), { announce: true })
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
      const parsed = parseProject(await file.text(), file.name.replace(/(\.likha|\.silex|\.html)?\.json$/i, ''))
      await createProject(parsed.name, false, parsed.data)
      if (parsed.importedFrom === 'silex-v3') {
        if (parsed.warnings?.length) {
          const body = openDialog('Silex V3 project imported (experimental)')
          body.append(element('p', `Imported “${parsed.name}” as a new Likha Web site. Some Silex V3 features were adjusted for compatibility and security:`))
          const list = element('ul')
          parsed.warnings.forEach(w => list.append(element('li', w)))
          body.append(list)
        } else {
          notify('Imported Silex V3 project (experimental) as a new website.')
        }
      } else {
        notify('Imported as a new website. Your existing projects are preserved.')
      }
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
  if (store.kind === 'cloud') document.querySelectorAll<HTMLElement>('.panel-footnote').forEach(note => { note.textContent = 'Cloud autosave runs at most every 30 seconds. Save explicitly before leaving, and download independent backups.' })
  editor = grapesjs.init({
    container: '#gjs', height: '100%', width: 'auto', storageManager: false, telemetry: false,
    panels: { defaults: [] }, jsInHtml: false, cssIcons: '',
    parser: { optionsHtml: { allowScripts: false, allowUnsafeAttr: false, allowUnsafeAttrValue: false } },
    canvas: { allowExternalDrop: false, frameContent: '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; style-src \'unsafe-inline\'; img-src data: https:; media-src https:; font-src https:; form-action \'none\'; base-uri \'none\'"></head><body></body></html>' },
    i18n: { locale: 'en', messages: { en: { styleManager: { sectors: { general: 'Layout', dimension: 'Size', typography: 'Typography', decorations: 'Appearance', flex: 'Flex & grid', position: 'Position & overflow', extra: 'Effects' } } } } },
    deviceManager: { devices: BUILTIN_DEVICES.map(d => ({ ...d })) },
    blockManager: { appendTo: '#blocks', appendOnClick: (block) => { insert(block.getContent() as string); closeMobilePanels() } },
    layerManager: { appendTo: '#layers' }, traitManager: { appendTo: '#traits' },
    // Mount selectors explicitly: the engine's shallow editor also inherits appendTo.
    selectorManager: { appendTo: '', states: [{ name: 'hover', label: 'Hover' }, { name: 'focus', label: 'Focus' }, { name: 'active', label: 'Active' }, { name: 'focus-visible', label: 'Focus visible' }] },
    styleManager: { appendTo: '#styles', sectors: [
      { id: 'general', name: 'Layout', open: true, properties: ['display', { property: 'gap', type: 'integer', units: ['px', 'rem', '%'] }, { property: 'cursor', type: 'select', defaults: 'auto', options: [{ id: 'auto', label: 'Auto' }, { id: 'pointer', label: 'Pointer' }, { id: 'default', label: 'Default' }, { id: 'text', label: 'Text' }, { id: 'not-allowed', label: 'Not allowed' }] }] },
      { id: 'dimension', name: 'Size & spacing', open: false, properties: ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', { property: 'aspect-ratio', type: 'base' }, { property: 'object-fit', type: 'select', defaults: 'fill', options: [{ id: 'fill', label: 'Fill' }, { id: 'cover', label: 'Cover' }, { id: 'contain', label: 'Contain' }, { id: 'none', label: 'None' }] }, 'margin', 'padding'] },
      { id: 'typography', name: 'Typography', open: false, properties: ['font-family', 'font-size', 'font-weight', { property: 'font-style', type: 'select', defaults: 'normal', options: [{ id: 'normal', label: 'Normal' }, { id: 'italic', label: 'Italic' }] }, 'line-height', 'letter-spacing', 'text-align', { property: 'text-decoration', type: 'select', defaults: 'none', options: [{ id: 'none', label: 'None' }, { id: 'underline', label: 'Underline' }, { id: 'line-through', label: 'Strikethrough' }] }, { property: 'text-transform', type: 'select', defaults: 'none', options: [{ id: 'none', label: 'None' }, { id: 'uppercase', label: 'Uppercase' }, { id: 'lowercase', label: 'Lowercase' }, { id: 'capitalize', label: 'Capitalize' }] }, 'color'] },
      { id: 'decorations', name: 'Appearance', open: false, properties: ['background-color', { property: 'background-image', type: 'base' }, { property: 'background-size', type: 'select', defaults: 'auto', options: [{ id: 'auto', label: 'Auto' }, { id: 'cover', label: 'Cover' }, { id: 'contain', label: 'Contain' }] }, { property: 'background-position', type: 'base' }, { property: 'background-repeat', type: 'select', defaults: 'repeat', options: [{ id: 'repeat', label: 'Repeat' }, { id: 'no-repeat', label: 'No repeat' }, { id: 'repeat-x', label: 'Repeat X' }, { id: 'repeat-y', label: 'Repeat Y' }] }, 'border', 'border-radius', 'box-shadow', 'opacity'] },
      { id: 'flex', name: 'Flex & grid', open: false, properties: ['flex-direction', 'justify-content', 'align-items', { property: 'align-self', type: 'select', defaults: 'auto', options: [{ id: 'auto', label: 'Auto' }, { id: 'flex-start', label: 'Start' }, { id: 'center', label: 'Center' }, { id: 'flex-end', label: 'End' }, { id: 'stretch', label: 'Stretch' }] }, 'flex-wrap', 'flex-grow', { property: 'flex-shrink', type: 'number', defaults: '1', min: 0 }, 'order', { property: 'grid-template-columns', type: 'base' }, { property: 'grid-template-rows', type: 'base' }, { property: 'grid-column', type: 'base' }, { property: 'grid-row', type: 'base' }] },
      { id: 'position', name: 'Position & overflow', open: false, properties: ['position', 'top', 'right', 'bottom', 'left', 'z-index', 'overflow'] },
      { id: 'extra', name: 'Effects', open: false, properties: ['transform', 'transition', { property: 'filter', type: 'base' }] },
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
  editor.on('load', () => {
    $('selectors').replaceChildren(editor.Selectors.render([]))
    configureInspector(editor, {
      onPickBackgroundImage: apply => {
        const assets = editor.Assets.getAll()
        const body = openDialog('Choose background image')
        if (!assets.length) {
          body.append(element('p', 'No images in your library yet. Upload an image or add an HTTPS URL in the Assets panel first.'), button('Open Assets panel', () => { modal.close(); showTab('assets') }, true))
          return
        }
        assets.forEach((asset, index) => {
          const src = asset.getSrc()
          const name = String(asset.get('name') || `Image ${index + 1}`)
          const btn = button(name, () => { apply(src); changed(); modal.close() })
          btn.className = 'asset-row'
          const img = element('img'); img.src = src; img.alt = ''
          btn.prepend(img)
          body.append(btn)
        })
      },
    })
    fitCanvas()
    updateSelection()
  })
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
  M2_SITE_BLOCKS.forEach(block => editor.Blocks.add(block.id, { label: block.label, category: block.category, content: block.content }))
  editor.Blocks.add('section-block', { label: 'Section', category: 'Layout', content: '<section class="wrap"><h2>Section heading</h2><p>Add your content here.</p></section>' })
  editor.Blocks.add('flex-row', { label: 'Flex row', category: 'Layout', content: '<div style="display:flex;gap:24px;flex-wrap:wrap;align-items:center"><div style="flex:1;min-width:220px"><p>Column one</p></div><div style="flex:1;min-width:220px"><p>Column two</p></div></div>' })
  editor.Blocks.add('grid-2', { label: '2-column grid', category: 'Layout', content: '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px"><div class="card"><h3>Column one</h3><p>Edit this card.</p></div><div class="card"><h3>Column two</h3><p>Edit this card.</p></div></div>' })
  editor.Blocks.add('cta-button', { label: 'Button', category: 'Elements', content: '<a class="button" href="#">Call to action</a>' })
  editor.Blocks.add('heading', { label: 'Heading', category: 'Elements', content: '<h2>Your heading</h2>' })
  editor.Blocks.add('divider', { label: 'Divider', category: 'Elements', content: '<hr>' })
  editor.Blocks.add('list', { label: 'List', category: 'Elements', content: '<ul><li>First item</li><li>Second item</li></ul>' })
  const blockIcons: Record<string, IconName> = {
    text: 'text', heading: 'heading', image: 'image', video: 'video', link: 'link', 'cta-button': 'link',
    container: 'square', 'section-block': 'section', 'flex-row': 'grid', 'grid-2': 'grid', divider: 'section',
    list: 'list', navigation: 'list', hero: 'section', cards: 'grid', footer: 'section',
    ...Object.fromEntries(M2_SITE_BLOCKS.map(b => [b.id, b.icon])),
  }
  editor.Blocks.getAll().forEach(block => block.set('media', iconMarkup(blockIcons[block.getId()] || 'form')))
  editor.on('update', changed)
  editor.on('style:property:update style:target', () => syncStatePreview(editor))
  editor.on('canvas:frame:load:body page:select', () => syncInteractionsCanvasCss(editor))
  editor.on('component:selected component:deselected undo redo selector:state', updateSelection)
  editor.on('page:select', renderPages)
  editor.on('asset:add asset:remove', renderAssets)
  let layerRefresh: ReturnType<typeof setTimeout>
  editor.on('component:add component:remove component:update', () => {
    if ($<HTMLInputElement>('layer-search').value) { clearTimeout(layerRefresh); layerRefresh = setTimeout(renderLayerSearch, 80) }
  })
  editor.on('destroy', () => clearTimeout(layerRefresh))
  cms = new LocalCms(editor)
  breakpoints = new BreakpointManager(editor)
  tokens = new DesignTokenManager(editor)
  customCss = new CustomCssManager(editor)
  cssPlugins = new CssPluginManager(editor)
  const contextMenu = attachContextMenuAndShortcuts(editor, {
    onCreateComponent: selected => askName('Create linked component', selected.getName(), name => {
      const symbol = editor.Components.addSymbol(selected)
      symbol.set('name', name)
      changed(); renderComponents()
    }),
    onNotify: notify,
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
  editor.on('destroy', () => { contextMenu.dispose(); simpleMode?.dispose(); onboardingTour?.stop() })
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
  if (matchMedia('(max-width:760px)').matches) { editor.Devices.select('mobile'); $<HTMLSelectElement>('device').value = 'mobile' }
  fitCanvas()
  closeMobilePanels()
  if (matchMedia('(min-width:761px) and (max-width:1100px)').matches) togglePanel('left', false)
  applyEditorMode(initialMode, { announce: false, persist: false })
  updateSelection()
  // Reject dangerous URLs entered through ordinary trait controls as well as imports.
  editor.on('component:update:attributes', (component: Component) => {
    const attributes = component.getAttributes()
    const isIframe = String(component.get('tagName') || '').toLowerCase() === 'iframe'
    for (const [name, value] of Object.entries(attributes)) {
      const lower = name.toLowerCase()
      if (/^on/i.test(name) || lower === 'srcdoc') {
        component.removeAttributes(name)
        notify('Unsafe attribute removed.')
        continue
      }
      if (isIframe && lower === 'src' && !safeEmbedUrl(String(value))) {
        component.removeAttributes(name)
        notify('Embed URL must be a valid public HTTPS URL.')
        continue
      }
      if (isIframe && lower === 'sandbox' && !safeEmbedSandbox(String(value))) {
        component.addAttributes({ sandbox: DEFAULT_EMBED_SANDBOX })
        notify('Unsafe iframe sandbox tokens were reset to the safe default.')
        continue
      }
      if (!isIframe && ['href', 'src', 'action', 'formaction'].includes(lower) && !safeUrl(String(value))) {
        component.removeAttributes(name)
        notify('Unsafe attribute removed. Use an HTTPS URL or a relative page link.')
      }
    }
  })
  status(store.savedLabel)
  onboardingTour = createOnboardingTour({
    onFinish: outcome => {
      notify(outcome === 'completed' ? 'Tour complete — happy building!' : 'Tutorial skipped. You can replay it anytime from Website options.')
    },
  })
  if (shouldAutoStartTour() && !new URL(location.href).searchParams.has('notour')) {
    setTimeout(() => onboardingTour?.start(0), 380)
  }
}
start().catch(error => { status('Could not open workspace'); report(error) })
