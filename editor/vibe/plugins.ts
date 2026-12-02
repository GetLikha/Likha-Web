/**
 * @fileoverview Entrypoint for the dedicated Dashboard Plugins page (`/plugins`).
 *
 * Manages optional plugin toggles, runs bidirectional Silex V3 / GrapesJS and
 * Penpot connector workflows against the active workspace repository, and
 * surfaces live Chrome Built-in AI (Gemini Nano) status + BYOK configuration.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import './dashboard.scss'
import './plugins.scss'
import './ui/motion.scss'
import { applyTheme, setTheme } from './ui/theme'
import { applyMotionPreference, installPageTransitions, staggerCards } from './ui/motion'
import { installIcons } from './ui/icons'
import { openRepository } from './platform-client'
import type { ProjectListing, ProjectRepository } from './project-store'
import { validateProject } from './project-format'
import {
  AiFallbackProviderId,
  AiProviderId,
  isPluginEnabled,
  LIKHA_PLUGIN_CATALOG,
  readAiPluginConfig,
  readEnabledPlugins,
  saveAiPluginConfig,
  setPluginEnabled,
} from './plugin-host'
import { convertSilexV3Project, exportToSilexV3, isSilexV3Project } from './connectors/silex-connector'
import { exportToGrapesJS, importFromGrapesJS } from './connectors/grapesjs-connector'
import { importFromPenpot } from './connectors/penpot-connector'
import { detectChromeNano, generateWebsiteEdit } from './connectors/ai-connector'
import { $, downloadBlob, element } from './shared/dom'
import { renderErrorWithSupport } from './ui/error-banner'

let store: ProjectRepository | null = null
let projects: ProjectListing[] = []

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

function renderReport(targetId: string, heading: string, items: string[]): void {
  const box = $(targetId)
  box.replaceChildren(element('strong', heading))
  if (items.length) {
    const ul = element('ul')
    for (const item of items) ul.append(element('li', item))
    box.append(ul)
  } else {
    box.append(element('p', 'No compatibility warnings — clean translation.'))
  }
  box.hidden = false
}

function renderPluginCards(): void {
  const grid = $('plugins-grid')
  const enabled = readEnabledPlugins()
  grid.replaceChildren()

  for (const manifest of LIKHA_PLUGIN_CATALOG) {
    const active = enabled.has(manifest.id)
    const card = element('article', undefined, `plugin-card${active ? '' : ' is-disabled'}`)

    const top = element('div', undefined, 'plugin-card-top')
    top.append(element('h2', manifest.name), element('span', `v${manifest.version}`, 'plugin-version'))

    const summary = element('p', manifest.summary, 'plugin-summary')
    const caps = element('div', undefined, 'plugin-caps')
    for (const cap of manifest.capabilities) caps.append(element('span', cap))

    const footer = element('div', undefined, 'plugin-card-footer')
    const toggleLabel = element('label', undefined, 'plugin-toggle')
    const checkbox = element('input')
    checkbox.type = 'checkbox'
    checkbox.checked = active
    const stateText = element('span', active ? 'Enabled' : 'Disabled')
    checkbox.onchange = () => {
      setPluginEnabled(manifest.id, checkbox.checked)
      card.classList.toggle('is-disabled', !checkbox.checked)
      stateText.textContent = checkbox.checked ? 'Enabled' : 'Disabled'
      setStatus(`${manifest.name} ${checkbox.checked ? 'enabled' : 'disabled'}.`)
    }
    toggleLabel.append(checkbox, stateText)

    const repoLink = element('a', 'GitHub repo ↗')
    repoLink.href = manifest.repoUrl
    repoLink.target = '_blank'
    repoLink.rel = 'noopener noreferrer'

    footer.append(toggleLabel, repoLink)
    card.append(top, summary, caps, footer)
    grid.append(card)
  }

  staggerCards(grid, '.plugin-card')
}

async function refreshSiteList(): Promise<void> {
  const select = $<HTMLSelectElement>('export-site-select')
  if (!store) return
  projects = await store.list()
  select.replaceChildren()
  if (!projects.length) {
    const emptyOpt = element('option', 'No sites in workspace yet')
    emptyOpt.value = ''
    select.append(emptyOpt)
    return
  }
  for (const project of projects) {
    const opt = element('option', `${project.name} (rev ${project.revision})`)
    opt.value = project.id
    select.append(opt)
  }
}

async function handleConnectorImport(file: File): Promise<void> {
  if (!store) throw new Error('Workspace is still loading. Try again in a moment.')
  const format = $<HTMLSelectElement>('import-connector-type').value
  const pluginNeeded = format === 'silex' ? 'silex-connector' : format === 'grapesjs' ? 'grapesjs-connector' : 'penpot-connector'
  if (!isPluginEnabled(pluginNeeded)) {
    throw new Error(`Enable the ${format.toUpperCase()} connector card above before importing.`)
  }

  let name = file.name.replace(/\.(?:json|penpot|zip)$/i, '') || 'Imported Site'
  let data: unknown
  let warnings: string[]

  const parseJsonFile = async (targetFile: File): Promise<unknown> => {
    try {
      return JSON.parse(await targetFile.text()) as unknown
    } catch {
      throw new Error('The selected file is not valid JSON.')
    }
  }

  if (format === 'penpot') {
    const isZip = /\.penpot$|\.zip$/i.test(file.name) || file.type === 'application/zip'
    const input = isZip
      ? new Uint8Array(await file.arrayBuffer())
      : (await parseJsonFile(file) as Record<string, unknown>)
    const res = importFromPenpot(input, name)
    name = res.name
    data = res.data
    warnings = [
      `Imported ${res.stats.pages} page(s), ${res.stats.elements} layer(s), and ${res.stats.tokens} color token(s).`,
      ...res.warnings,
    ]
  } else {
    const parsed = await parseJsonFile(file)
    if (format === 'silex') {
      if (!isSilexV3Project(parsed)) {
        throw new Error('Selected file does not look like a Silex V3 website.json project.')
      }
      const res = convertSilexV3Project(parsed, name)
      name = res.name
      data = res.data
      warnings = res.warnings
    } else {
      const res = importFromGrapesJS(parsed, name)
      name = res.name
      data = res.data
      warnings = res.warnings
    }
  }

  validateProject(data as never)
  const saved = await store.save({
    id: crypto.randomUUID(),
    name,
    revision: 0,
    updatedAt: '',
    data: data as never,
  }, 0)

  await refreshSiteList()
  renderReport('import-report', `Imported "${saved.name}" into your workspace`, warnings)
  setStatus(`Imported "${saved.name}". Open it anytime from All sites.`)
}

async function handleConnectorExport(): Promise<void> {
  if (!store) throw new Error('Workspace is still loading.')
  const siteId = $<HTMLSelectElement>('export-site-select').value
  if (!siteId) throw new Error('Select a site to export first.')
  const format = $<HTMLSelectElement>('export-connector-type').value
  const pluginNeeded = format === 'silex' ? 'silex-connector' : 'grapesjs-connector'
  if (!isPluginEnabled(pluginNeeded)) {
    throw new Error(`Enable the ${format === 'silex' ? 'Silex V3' : 'GrapesJS'} connector above before exporting.`)
  }

  const record = await store.get(siteId)
  if (!record) throw new Error('Could not load the selected site.')

  if (format === 'silex') {
    const res = exportToSilexV3(record.name, record.data)
    downloadBlob(res.filename, res.json, 'application/json')
    renderReport('export-report', `Exported ${res.filename}`, res.warnings)
    setStatus(`Exported "${record.name}" to Silex V3 format.`)
  } else {
    const res = exportToGrapesJS(record.name, record.data)
    downloadBlob(res.filename, res.json, 'application/json')
    const reportLines = [
      ...res.report.translated.map(t => `Translated: ${t}`),
      ...res.report.omitted.map(o => `Omitted (Likha-only): ${o}`),
      ...res.report.warnings,
    ]
    renderReport('export-report', `Exported ${res.filename}`, reportLines)
    setStatus(`Exported "${record.name}" to portable GrapesJS format.`)
  }
}

async function initAiWorkbench(): Promise<void> {
  const config = readAiPluginConfig()
  const providerEl = $<HTMLSelectElement>('ai-provider')
  const fallbackEl = $<HTMLSelectElement>('ai-fallback-provider')
  const keyEl = $<HTMLInputElement>('ai-api-key')
  const modelEl = $<HTMLInputElement>('ai-model')
  const ollamaEl = $<HTMLInputElement>('ai-ollama-url')

  providerEl.value = config.provider
  fallbackEl.value = config.fallbackProvider
  keyEl.value = config.apiKey
  modelEl.value = config.model
  ollamaEl.value = config.ollamaUrl

  const syncFieldVisibility = () => {
    const p = providerEl.value as AiProviderId
    const fb = fallbackEl.value as AiFallbackProviderId
    $('ai-fallback-wrap').hidden = p !== 'chrome-nano'
    const needsKey = (p !== 'chrome-nano' && p !== 'ollama') || (p === 'chrome-nano' && fb !== 'none' && fb !== 'ollama')
    const needsOllama = p === 'ollama' || (p === 'chrome-nano' && fb === 'ollama')
    $('ai-key-wrap').hidden = !needsKey
    $('ai-ollama-wrap').hidden = !needsOllama
  }
  providerEl.onchange = syncFieldVisibility
  fallbackEl.onchange = syncFieldVisibility
  syncFieldVisibility()

  const nano = await detectChromeNano()
  $('ai-nano-status').textContent = nano.message

  $<HTMLFormElement>('ai-config-form').onsubmit = event => {
    event.preventDefault()
    saveAiPluginConfig({
      provider: providerEl.value as AiProviderId,
      fallbackProvider: fallbackEl.value as AiFallbackProviderId,
      apiKey: keyEl.value,
      model: modelEl.value,
      ollamaUrl: ollamaEl.value,
    })
    setStatus('AI connector settings saved locally in this browser.')
  }

  $('ai-test-btn').onclick = () => {
    void (async () => {
      try {
        const current = saveAiPluginConfig({
          provider: providerEl.value as AiProviderId,
          fallbackProvider: fallbackEl.value as AiFallbackProviderId,
          apiKey: keyEl.value,
          model: modelEl.value,
          ollamaUrl: ollamaEl.value,
        })
        if (current.provider === 'chrome-nano') {
          const check = await detectChromeNano()
          $('ai-nano-status').textContent = check.message
          setStatus(check.message, check.availability === 'unavailable')
          return
        }
        setStatus(`Testing ${current.provider} connection…`)
        const res = await generateWebsiteEdit(
          'Return a minimal <h2>Hello from Likha AI</h2> heading.',
          { siteName: 'Connectivity Test' },
          current,
        )
        setStatus(`Provider "${res.provider}" responded cleanly: ${res.summary}`)
      } catch (error) {
        reportPluginError(error, 'AI Provider Test')
      }
    })()
  }
}

applyTheme()
applyMotionPreference()
installPageTransitions()
installIcons(document.body)
renderPluginCards()

$('theme').onclick = () => {
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
}

const fileInput = $<HTMLInputElement>('connector-file-input')
$('run-connector-import').onclick = () => fileInput.click()
fileInput.onchange = () => {
  const file = fileInput.files?.[0]
  fileInput.value = ''
  if (!file) return
  void handleConnectorImport(file).catch(error => {
    reportPluginError(error, 'Connector Import')
  })
}

$('run-connector-export').onclick = () => {
  void handleConnectorExport().catch(error => {
    reportPluginError(error, 'Connector Export')
  })
}

void (async () => {
  try {
    store = await openRepository()
    await refreshSiteList()
    await initAiWorkbench()
    setStatus('Plugin registry ready. All connectors are optional and isolated from core sites.')
  } catch (error) {
    reportPluginError(error, 'Open Workspace')
  }
})()
