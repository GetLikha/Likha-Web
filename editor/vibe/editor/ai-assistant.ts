/**
 * @fileoverview In-editor AI Assistant dialog powered by `likha-plugin-ai` v0.1.0.
 *
 * Only active when the optional `ai-connector` plugin is enabled. Prioritizes
 * Chrome's built-in on-device Gemini Nano ($0 local inference) so users can
 * prompt AI to edit selected elements or generate new responsive sections with
 * strict HTML/CSS sanitization and full Undo (`Ctrl+Z`) support.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import type { DialogUi } from './dialog-helpers'
import { readAiPluginConfig } from '../plugin-host'
import { detectChromeNano, generateWebsiteEdit } from '../connectors/ai-connector'
import { element } from '../shared/dom'

export interface AiAssistantHost {
  ui: DialogUi
  editor: Editor
  siteName: string
  onChanged: () => void
}

/**
 * Opens the in-editor AI Website Assistant dialog, letting the user prompt
 * Chrome's built-in Gemini Nano (or their configured BYOK/Ollama provider) to
 * replace the selected component or append a new section to the current page.
 */
export async function openAiAssistantDialog(host: AiAssistantHost): Promise<void> {
  const { ui, editor } = host
  const config = readAiPluginConfig()
  const selected = editor.getSelected()
  const pageName = editor.Pages.getSelected()?.getName() || 'Home'

  const body = ui.openDialog('AI Website Assistant')
  const statusLine = element('p', 'Checking local AI availability…')
  body.append(statusLine)

  if (config.provider === 'chrome-nano') {
    const nano = await detectChromeNano()
    statusLine.textContent = nano.message
  } else {
    statusLine.textContent = `Active provider: ${config.provider}. Configure providers anytime in Dashboard → Plugins.`
  }

  const modeSelect = element('select')
  const optInsert = element('option', 'Insert as a new section')
  optInsert.value = 'insert'
  modeSelect.append(optInsert)
  if (selected && selected.get('type') !== 'wrapper') {
    const optReplace = element('option', `Replace selected <${selected.get('tagName') || 'element'}>`)
    optReplace.value = 'replace'
    modeSelect.append(optReplace)
  }

  const promptArea = element('textarea')
  promptArea.rows = 4
  promptArea.placeholder = 'Example: Create a clean 3-column pricing section with clear headings and a button…'
  promptArea.maxLength = 2000

  const runBtn = ui.button('Generate & apply', async () => {
    const instruction = promptArea.value.trim()
    if (!instruction) {
      ui.report(new Error('Describe the website change you want AI to make.'))
      return
    }
    runBtn.disabled = true
    statusLine.textContent = config.provider === 'chrome-nano'
      ? 'Prompting Chrome Built-in AI (Gemini Nano) locally…'
      : `Prompting ${config.provider}…`
    try {
      const result = await generateWebsiteEdit(
        instruction,
        {
          siteName: host.siteName,
          pageName,
          selectedHtml: selected ? selected.toHTML() : undefined,
          selectedTag: selected ? String(selected.get('tagName') || '') : undefined,
        },
        config,
      )
      if (!result.html.trim()) {
        throw new Error('AI returned an empty or unsafe snippet after sanitization. Try rephrasing your prompt.')
      }

      if (modeSelect.value === 'replace' && selected && selected.get('type') !== 'wrapper') {
        const replaced = selected.replaceWith(result.html)
        if (Array.isArray(replaced) && replaced[0]) editor.select(replaced[0])
      } else {
        const target = editor.getWrapper()?.find('main')[0] || editor.getWrapper()
        const added = target?.append(result.html)
        if (Array.isArray(added) && added[0]) editor.select(added[0])
      }

      if (result.css) {
        editor.Css.addRules(result.css)
      }
      host.onChanged()
      ui.closeDialog()
      ui.notify(`${result.summary} (Press Ctrl+Z to undo)`)
    } catch (error) {
      statusLine.textContent = error instanceof Error ? error.message : 'AI edit failed.'
      ui.report(error)
    } finally {
      runBtn.disabled = false
    }
  }, true)

  const settingsLink = element('a', 'Plugin & AI settings ↗')
  settingsLink.href = '/plugins'

  body.append(
    element('label', 'Action: '),
    modeSelect,
    promptArea,
    element('div', undefined, 'dialog-actions'),
  )
  body.lastElementChild!.append(runBtn, settingsLink)
  promptArea.focus()
}
