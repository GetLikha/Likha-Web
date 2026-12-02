/**
 * @fileoverview Entrypoint for the dedicated Dashboard Plugins Marketplace (`/plugins`).
 *
 * Features:
 * - Plugins start uninstalled and disabled by default (`defaultEnabled: false`).
 * - Fetches live release versions and changelogs directly from GitHub with a
 *   15-minute cache and manual "Check GitHub updates" action.
 * - Explicit Install, Update, Enable/Disable, and Uninstall lifecycle.
 * - Search bar + category filter pills ready for a future community registry repo.
 * - Clean per-plugin Settings modal housing setup tools, import/export actions,
 *   AI provider settings, and GitHub version history (no cluttered bottom workbench).
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import './dashboard.scss'
import './plugins.scss'
import './ui/motion.scss'
import { applyTheme, setTheme } from './ui/theme'
import { applyMotionPreference, installPageTransitions, staggerCards } from './ui/motion'
import { installIcons } from './ui/icons'
import { createPluginIconBadge } from './ui/plugin-icons'
import { openRepository } from './platform-client'
import type { ProjectListing, ProjectRepository } from './project-store'
import { validateProject } from './project-format'
import {
  AiFallbackProviderId,
  AiProviderId,
  installPlugin,
  LIKHA_PLUGIN_CATALOG,
  LikhaPluginCategory,
  LikhaPluginId,
  LikhaPluginManifest,
  readAiPluginConfig,
  readInstalledPlugins,
  saveAiPluginConfig,
  setPluginEnabled,
  uninstallPlugin,
} from './plugin-host'
import {
  fetchGitHubPluginReleases,
  filterPluginCatalog,
  hasNewerRelease,
  PluginReleaseStatus,
} from './plugin-registry'
import { convertSilexV3Project, exportToSilexV3, isSilexV3Project } from './connectors/silex-connector'
import { exportToGrapesJS, importFromGrapesJS } from './connectors/grapesjs-connector'
import { importFromPenpot } from './connectors/penpot-connector'
import { detectChromeNano, generateWebsiteEdit } from './connectors/ai-connector'
import { detectDefaultCurrency } from './shared/store-data'
import { $, downloadBlob, element } from './shared/dom'
import { isFeatureEnabled } from './shared/feature-flags'
import { renderErrorWithSupport } from './ui/error-banner'

let store: ProjectRepository | null = null
let projects: ProjectListing[] = []
let activeFilter: 'all' | 'installed' | LikhaPluginCategory = 'all'
let searchQuery = ''
let activeImportPlugin: LikhaPluginId | null = null
const releaseMap = new Map<string, PluginReleaseStatus>()

function setStatus(text: string, error = false): void {
  const el = $('plugins-status')
  el.textContent = text
  el.classList.toggle('error', error)
}

function reportPluginError(error: unknown, action?: string): void {
  const el = $('plugins-status')
  el.classList.add('error')
  renderErrorWithSupport(el, error, { surface: 'plugins', action })
}

function renderReport(container: HTMLElement, heading: string, items: string[]): void {
  container.replaceChildren(element('strong', heading))
  if (items.length) {
    const ul = element('ul')
    for (const item of items) ul.append(element('li', item))
    container.append(ul)
  } else {
    container.append(element('p', 'No compatibility warnings — clean translation.'))
  }
  container.hidden = false
}

async function refreshReleases(forceRefresh = false): Promise<void> {
  setStatus(forceRefresh ? 'Checking GitHub for the latest plugin releases…' : 'Syncing plugin versions from GitHub…')
  await Promise.all(
    LIKHA_PLUGIN_CATALOG.map(async manifest => {
      const status = await fetchGitHubPluginReleases(manifest.githubRepo, manifest.version, { forceRefresh })
      releaseMap.set(manifest.id, status)
    }),
  )
  renderPluginCards()
  const installedCount = Object.keys(readInstalledPlugins()).length
  setStatus(
    installedCount
      ? `${installedCount} plugin${installedCount === 1 ? '' : 's'} installed. Versions synced from GitHub.`
      : 'No plugins installed yet. Click Install on any plugin card to download its latest GitHub release.',
  )
}

function renderPluginCards(): void {
  const grid = $('plugins-grid')
  const installedMap = readInstalledPlugins()
  const installedIds = new Set(Object.keys(installedMap))
  const filtered = filterPluginCatalog(LIKHA_PLUGIN_CATALOG, searchQuery, activeFilter, installedIds) as LikhaPluginManifest[]
  grid.replaceChildren()

  if (!filtered.length) {
    grid.append(element('p', 'No plugins match your search or filter.', 'plugins-empty'))
    return
  }

  for (const manifest of filtered) {
    const installed = installedMap[manifest.id]
    const rel = releaseMap.get(manifest.id)
    const latestVersion = rel?.latestVersion ?? manifest.version
    const updateAvailable = Boolean(installed && hasNewerRelease(installed.installedVersion, latestVersion))

    const card = element('article', undefined, `plugin-card${installed?.enabled ? '' : ' is-disabled'}`)
    const top = element('div', undefined, 'plugin-card-top')
    const identity = element('div', undefined, 'plugin-card-identity')
    identity.append(createPluginIconBadge(manifest.id, 'md'), element('h2', manifest.name))
    const versionBadgeText = installed
      ? `v${installed.installedVersion}${updateAvailable ? ` → v${latestVersion}` : ''}`
      : `v${latestVersion}`
    top.append(
      identity,
      element('span', versionBadgeText, `plugin-version${updateAvailable ? ' has-update' : ''}`),
    )

    const summary = element('p', manifest.summary, 'plugin-summary')
    const caps = element('div', undefined, 'plugin-caps')
    for (const cap of manifest.capabilities) caps.append(element('span', cap))

    const footer = element('div', undefined, 'plugin-card-footer')

    if (!installed) {
      const installBtn = element('button', `Install v${latestVersion}`, 'primary plugin-action-btn')
      installBtn.type = 'button'
      installBtn.onclick = async () => {
        installBtn.disabled = true
        installBtn.textContent = 'Installing…'
        try {
          const fresh = await fetchGitHubPluginReleases(manifest.githubRepo, manifest.version, { forceRefresh: true })
          releaseMap.set(manifest.id, fresh)
          installPlugin(manifest.id, fresh.latestVersion, fresh.releases[0]?.notes)
          renderPluginCards()
          setStatus(`Installed ${manifest.name} v${fresh.latestVersion} from GitHub.`)
        } catch (err) {
          reportPluginError(err, `Install ${manifest.name}`)
          renderPluginCards()
        }
      }
      const repoLink = element('a', 'GitHub ↗')
      repoLink.href = manifest.repoUrl
      repoLink.target = '_blank'
      repoLink.rel = 'noopener noreferrer'
      footer.append(installBtn, repoLink)
    } else {
      const toggleLabel = element('label', undefined, 'plugin-toggle')
      const checkbox = element('input')
      checkbox.type = 'checkbox'
      checkbox.checked = installed.enabled
      const stateText = element('span', installed.enabled ? 'Enabled' : 'Disabled')
      checkbox.onchange = () => {
        setPluginEnabled(manifest.id, checkbox.checked)
        card.classList.toggle('is-disabled', !checkbox.checked)
        stateText.textContent = checkbox.checked ? 'Enabled' : 'Disabled'
        setStatus(`${manifest.name} ${checkbox.checked ? 'enabled' : 'disabled'}.`)
      }
      toggleLabel.append(checkbox, stateText)

      const actions = element('div', undefined, 'plugin-card-actions')
      if (updateAvailable) {
        const updateBtn = element('button', `Update to v${latestVersion}`, 'primary plugin-action-btn')
        updateBtn.type = 'button'
        updateBtn.onclick = async () => {
          updateBtn.disabled = true
          updateBtn.textContent = 'Updating…'
          const fresh = await fetchGitHubPluginReleases(manifest.githubRepo, manifest.version, { forceRefresh: true })
          releaseMap.set(manifest.id, fresh)
          installPlugin(manifest.id, fresh.latestVersion, fresh.releases[0]?.notes)
          renderPluginCards()
          setStatus(`Updated ${manifest.name} to v${fresh.latestVersion}.`)
        }
        actions.append(updateBtn)
      }
      const settingsBtn = element('button', 'Settings', 'plugin-settings-btn')
      settingsBtn.type = 'button'
      settingsBtn.onclick = () => openPluginSettings(manifest)
      actions.append(settingsBtn)
      footer.append(toggleLabel, actions)
    }

    card.append(top, summary, caps, footer)
    grid.append(card)
  }

  staggerCards(grid, '.plugin-card')
}

async function runConnectorImport(pluginId: LikhaPluginId, file: File, reportBox: HTMLElement): Promise<void> {
  if (!store) throw new Error('Workspace is still loading. Try again in a moment.')
  let name = file.name.replace(/\.(?:json|penpot|zip)$/i, '') || 'Imported Site'
  let data: unknown
  let warnings: string[]

  const parseJson = async (): Promise<unknown> => {
    try { return JSON.parse(await file.text()) as unknown }
    catch { throw new Error('The selected file is not valid JSON.') }
  }

  if (pluginId === 'penpot-connector') {
    const isZip = /\.penpot$|\.zip$/i.test(file.name) || file.type === 'application/zip'
    const input = isZip ? new Uint8Array(await file.arrayBuffer()) : (await parseJson() as Record<string, unknown>)
    const res = importFromPenpot(input, name)
    name = res.name
    data = res.data
    warnings = [`Imported ${res.stats.pages} page(s), ${res.stats.elements} layer(s), ${res.stats.tokens} token(s).`, ...res.warnings]
  } else if (pluginId === 'silex-connector') {
    const parsed = await parseJson()
    if (!isSilexV3Project(parsed)) throw new Error('Selected file is not a valid Silex V3 website.json project.')
    const res = convertSilexV3Project(parsed, name)
    name = res.name; data = res.data; warnings = res.warnings
  } else {
    const parsed = await parseJson()
    const res = importFromGrapesJS(parsed, name)
    name = res.name; data = res.data; warnings = res.warnings
  }

  validateProject(data as never)
  const saved = await store.save({ id: crypto.randomUUID(), name, revision: 0, updatedAt: '', data: data as never }, 0)
  projects = await store.list()
  renderReport(reportBox, `Imported “${saved.name}” into workspace`, warnings)
  setStatus(`Imported “${saved.name}” via ${pluginId}.`)
}

function buildConnectorSettingsSection(manifest: LikhaPluginManifest): HTMLElement {
  const section = element('section', undefined, 'plugin-settings-section')
  section.append(element('h3', 'Import & Export Setup'))
  const report = element('div', undefined, 'compat-report')
  report.hidden = true

  const importBtn = element('button', `Choose file & import (${manifest.name})`, 'primary')
  importBtn.type = 'button'
  importBtn.onclick = () => {
    activeImportPlugin = manifest.id
    const input = $<HTMLInputElement>('connector-file-input')
    input.onchange = async () => {
      const file = input.files?.[0]
      input.value = ''
      if (!file || !activeImportPlugin) return
      try { await runConnectorImport(activeImportPlugin, file, report) }
      catch (err) { reportPluginError(err, `Import via ${manifest.name}`) }
    }
    input.click()
  }
  section.append(importBtn)

  if (manifest.id === 'silex-connector' || manifest.id === 'grapesjs-connector') {
    const row = element('div', undefined, 'plugin-settings-row')
    const select = element('select')
    if (!projects.length) {
      const opt = element('option', 'No sites in workspace yet')
      opt.value = ''
      select.append(opt)
    } else {
      for (const p of projects) {
        const opt = element('option', `${p.name} (rev ${p.revision})`)
        opt.value = p.id
        select.append(opt)
      }
    }
    const exportBtn = element('button', 'Export selected site')
    exportBtn.type = 'button'
    exportBtn.onclick = async () => {
      if (!store || !select.value) return
      try {
        const loaded = await store.get(select.value)
        if (!loaded) throw new Error('Selected site could not be loaded.')
        if (manifest.id === 'silex-connector') {
          const res = exportToSilexV3(loaded.name, loaded.data)
          downloadBlob(res.filename, res.json, 'application/json')
          renderReport(report, `Exported “${loaded.name}” to Silex V3`, res.warnings)
        } else {
          const res = exportToGrapesJS(loaded.name, loaded.data)
          downloadBlob(res.filename, res.json, 'application/json')
          renderReport(report, `Exported “${loaded.name}” to GrapesJS`, res.report.warnings)
        }
      } catch (err) {
        reportPluginError(err, `Export via ${manifest.name}`)
      }
    }
    row.append(select, exportBtn)
    section.append(row)
  }

  section.append(report)
  return section
}

function buildAiSettingsSection(): HTMLElement {
  const section = element('section', undefined, 'plugin-settings-section')
  section.append(element('h3', 'AI Provider & Local Gemini Nano'))
  const nanoNote = element('p', 'Checking Chrome Built-in AI (Gemini Nano) availability…', 'plugin-settings-note')
  void detectChromeNano().then(status => { nanoNote.textContent = status.message })
  section.append(nanoNote)

  const cfg = readAiPluginConfig()
  const form = element('form', undefined, 'ai-config-form')
  const providerSel = element('select')
  for (const [val, label] of [
    ['chrome-nano', 'Chrome Built-in AI — Gemini Nano ($0 local)'],
    ['ollama', 'Ollama (Local HTTP, $0)'],
    ['openai', 'OpenAI (ChatGPT API — BYOK)'],
    ['anthropic', 'Anthropic (Claude API — BYOK)'],
    ['gemini', 'Google Gemini API — BYOK'],
  ] as const) {
    const o = element('option', label); o.value = val; providerSel.append(o)
  }
  providerSel.value = cfg.provider

  const fallbackSel = element('select')
  for (const [val, label] of [
    ['none', 'None — degrade gracefully ($0, never call cloud)'],
    ['ollama', 'Ollama (Local HTTP, $0)'],
    ['openai', 'OpenAI (only if API key linked)'],
    ['anthropic', 'Anthropic (only if API key linked)'],
    ['gemini', 'Google Gemini (only if API key linked)'],
  ] as const) {
    const o = element('option', label); o.value = val; fallbackSel.append(o)
  }
  fallbackSel.value = cfg.fallbackProvider

  const keyInput = element('input'); keyInput.type = 'password'; keyInput.value = cfg.apiKey; keyInput.placeholder = 'Optional for Chrome Nano / Ollama'
  const modelInput = element('input'); modelInput.type = 'text'; modelInput.value = cfg.model; modelInput.placeholder = 'Optional model override'
  const ollamaInput = element('input'); ollamaInput.type = 'url'; ollamaInput.value = cfg.ollamaUrl

  const field = (label: string, control: HTMLElement) => {
    const l = element('label', label); l.append(control); return l
  }
  const report = element('div', undefined, 'compat-report'); report.hidden = true
  const actions = element('div', undefined, 'plugin-settings-row')
  const saveBtn = element('button', 'Save AI settings', 'primary'); saveBtn.type = 'submit'
  const testBtn = element('button', 'Test provider'); testBtn.type = 'button'

  form.onsubmit = ev => {
    ev.preventDefault()
    saveAiPluginConfig({
      provider: providerSel.value as AiProviderId,
      fallbackProvider: fallbackSel.value as AiFallbackProviderId,
      apiKey: keyInput.value,
      model: modelInput.value,
      ollamaUrl: ollamaInput.value,
    })
    renderReport(report, 'AI settings saved locally in this browser', [])
  }
  testBtn.onclick = async () => {
    try {
      const saved = saveAiPluginConfig({
        provider: providerSel.value as AiProviderId,
        fallbackProvider: fallbackSel.value as AiFallbackProviderId,
        apiKey: keyInput.value,
        model: modelInput.value,
        ollamaUrl: ollamaInput.value,
      })
      const out = await generateWebsiteEdit('Create a one-line welcome heading.', {}, saved)
      renderReport(report, `Provider verified (${out.provider})`, [out.summary])
    } catch (err) {
      reportPluginError(err, 'Test AI provider')
    }
  }
  actions.append(saveBtn, testBtn)
  form.append(
    field('Active provider', providerSel),
    field('Fallback if local AI is unsupported', fallbackSel),
    field('API key (local browser only)', keyInput),
    field('Model override', modelInput),
    field('Ollama endpoint', ollamaInput),
    actions,
  )
  section.append(form, report)
  return section
}

function buildSiteFeatureSettingsSection(manifest: LikhaPluginManifest): HTMLElement {
  const section = element('section', undefined, 'plugin-settings-section')
  if (manifest.id === 'search-connector') {
    section.append(
      element('h3', 'Client-Side Site Search Setup'),
      element('p', 'Drop a Site Search Bar block onto any page in the Editor. Use data-likha-tags="#tag1 #tag2" or the Search Tags inspector to route #hashtag searches directly to sections, products, CMS articles, and contact blocks. On export or publish, Likha Web automatically builds assets/search-index.json ($0 backend).', 'plugin-settings-note'),
    )
  } else {
    const detected = detectDefaultCurrency()
    section.append(
      element('h3', 'Zero-Backend Storefront Setup'),
      element('p', `Open any site in the Editor and click “Store” to add products, load the Cafe/Menu or Retail preset, and configure Stripe Payment Links, PayMongo Links, PayPal Cart Upload, Shopify Cart Permalinks, or WhatsApp/Email Order Requests. Auto-detected region currency: ${detected} (falls back to USD on error).`, 'plugin-settings-note'),
    )
  }
  const openDash = element('a', 'Open sites to configure in Editor →', 'primary plugin-action-btn')
  openDash.href = '/dashboard'
  section.append(openDash)
  return section
}

function openPluginSettings(manifest: LikhaPluginManifest): void {
  const dialog = $<HTMLDialogElement>('plugin-settings-dialog')
  const titleEl = $('plugin-settings-title')
  titleEl.replaceChildren(createPluginIconBadge(manifest.id, 'sm'), element('span', manifest.name))
  $('plugin-settings-eyebrow').textContent = `${manifest.githubRepo} · SETTINGS & VERSION HISTORY`
  const body = $('plugin-settings-body')
  body.replaceChildren()

  const installed = readInstalledPlugins()[manifest.id]
  const rel = releaseMap.get(manifest.id)
  const latestVersion = rel?.latestVersion ?? manifest.version
  const updateAvailable = Boolean(installed && hasNewerRelease(installed.installedVersion, latestVersion))

  // 1. Plugin-specific setup section
  if (manifest.category === 'connector') body.append(buildConnectorSettingsSection(manifest))
  else if (manifest.id === 'ai-connector') body.append(buildAiSettingsSection())
  else body.append(buildSiteFeatureSettingsSection(manifest))

  // 2. GitHub Version History & Lifecycle section
  const verSection = element('section', undefined, 'plugin-settings-section')
  verSection.append(element('h3', 'Version History (GitHub Releases)'))

  const metaRow = element('div', undefined, 'plugin-settings-row')
  metaRow.append(element('span', `Installed: v${installed?.installedVersion ?? manifest.version} · Latest on GitHub: v${latestVersion}`, 'plugin-settings-note'))

  const checkBtn = element('button', 'Check for updates')
  checkBtn.type = 'button'
  checkBtn.onclick = async () => {
    checkBtn.disabled = true
    checkBtn.textContent = 'Checking…'
    const fresh = await fetchGitHubPluginReleases(manifest.githubRepo, manifest.version, { forceRefresh: true })
    releaseMap.set(manifest.id, fresh)
    renderPluginCards()
    openPluginSettings(manifest)
  }
  metaRow.append(checkBtn)

  if (updateAvailable) {
    const updateBtn = element('button', `Update to v${latestVersion}`, 'primary')
    updateBtn.type = 'button'
    updateBtn.onclick = () => {
      installPlugin(manifest.id, latestVersion, rel?.releases[0]?.notes)
      renderPluginCards()
      openPluginSettings(manifest)
      setStatus(`Updated ${manifest.name} to v${latestVersion}.`)
    }
    metaRow.append(updateBtn)
  }
  verSection.append(metaRow)

  const list = element('ul', undefined, 'release-history-list')
  const releases = rel?.releases ?? []
  if (!releases.length) {
    list.append(element('li', 'No GitHub releases found yet.'))
  } else {
    for (const r of releases) {
      const li = element('li')
      const head = element('div', undefined, 'release-history-head')
      const tagLink = element('a', `${r.tagName}${r.title !== r.tagName ? ` — ${r.title}` : ''}`)
      tagLink.href = r.htmlUrl
      tagLink.target = '_blank'
      tagLink.rel = 'noopener noreferrer'
      const date = element('small', r.publishedAt ? new Date(r.publishedAt).toLocaleDateString() : 'Tagged release')
      head.append(tagLink, date)
      li.append(head, element('p', r.notes))
      list.append(li)
    }
  }
  verSection.append(list)

  const dangerRow = element('div', undefined, 'plugin-settings-danger')
  const uninstallBtn = element('button', 'Uninstall plugin', 'danger-btn')
  uninstallBtn.type = 'button'
  uninstallBtn.onclick = () => {
    uninstallPlugin(manifest.id)
    dialog.close()
    renderPluginCards()
    setStatus(`Uninstalled ${manifest.name}.`)
  }
  const repoLink = element('a', `View ${manifest.githubRepo} on GitHub ↗`)
  repoLink.href = manifest.repoUrl
  repoLink.target = '_blank'
  repoLink.rel = 'noopener noreferrer'
  dangerRow.append(uninstallBtn, repoLink)
  verSection.append(dangerRow)

  body.append(verSection)
  if (!dialog.open) dialog.showModal()
}

async function init(): Promise<void> {
  applyTheme()
  applyMotionPreference()
  installIcons(document.body)
  installPageTransitions()
  $('theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')

  if (!isFeatureEnabled('pluginMarketplace')) {
    setStatus('The Plugin Marketplace is temporarily paused during Core Stabilization.')
    const grid = $('plugins-grid')
    grid.replaceChildren(
      element(
        'p',
        'Experimental plugins and marketplace sync are frozen while the core visual editor is being stabilized. Return to your Sites dashboard to continue editing.',
      ),
    )
    const checkBtn = document.getElementById('check-all-updates') as HTMLButtonElement | null
    if (checkBtn) checkBtn.disabled = true
    return
  }

  $('plugin-settings-close').onclick = () => $<HTMLDialogElement>('plugin-settings-dialog').close()
  $('check-all-updates').onclick = () => void refreshReleases(true)

  const searchInput = $<HTMLInputElement>('plugins-search-input')
  searchInput.oninput = () => {
    searchQuery = searchInput.value
    renderPluginCards()
  }

  $('plugins-filters').addEventListener('click', ev => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-filter]')
    if (!btn) return
    activeFilter = (btn.dataset.filter as typeof activeFilter) || 'all'
    for (const pill of Array.from($('plugins-filters').querySelectorAll('.filter-pill'))) {
      pill.classList.toggle('is-active', pill === btn)
    }
    renderPluginCards()
  })

  renderPluginCards()
  void refreshReleases(false)

  try {
    store = await openRepository()
    projects = await store.list()
  } catch (err) {
    reportPluginError(err, 'Load workspace sites')
  }
}

void init()
