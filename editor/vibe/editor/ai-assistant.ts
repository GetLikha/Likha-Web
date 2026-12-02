/**
 * @fileoverview Floating contextual AI Prompt Card powered by `likha-plugin-ai`.
 *
 * Opens beside and below the cursor (from right-click "Use AI…",
 * `Ctrl/Cmd+Shift+I`, or the topbar "AI Edit" button) when the optional
 * `ai-connector` plugin is enabled.
 *
 * UX & resilience guarantees:
 * - Prioritizes Chrome's built-in on-device Gemini Nano ($0 local inference).
 * - Displays a live `<progress>` bar + percentage while Gemini Nano downloads.
 * - Gracefully degrades on unsupported hardware/browsers, falling back to a
 *   cloud/Ollama provider **if and only if** the user explicitly linked one.
 * - Sanitizes all AI output before insertion, with full `Ctrl+Z` Undo support.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import type { DialogUi } from './dialog-helpers'
import { readAiPluginConfig } from '../plugin-host'
import { detectChromeNano, generateWebsiteEdit, resolveEffectiveAiProvider } from '../connectors/ai-connector'
import { element } from '../shared/dom'

export interface AiAssistantHost {
  ui: DialogUi
  editor: Editor
  siteName: string
  onChanged: () => void
}

export interface FloatingAnchor {
  x: number
  y: number
}

let activeCardCleanup: (() => void) | null = null

/** Computes a viewport-clamped floating position beside and below the cursor/anchor. */
export function computeFloatingCardPosition(
  anchor: FloatingAnchor | undefined,
  cardWidth: number,
  cardHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): { left: number; top: number } {
  const margin = 12
  const rawX = anchor ? anchor.x + 14 : Math.round((viewportWidth - cardWidth) / 2)
  const rawY = anchor ? anchor.y + 14 : Math.round(viewportHeight * 0.22)
  const left = Math.max(margin, Math.min(rawX, viewportWidth - cardWidth - margin))
  const top = Math.max(margin, Math.min(rawY, viewportHeight - cardHeight - margin))
  return { left, top }
}

/** Closes any currently open floating AI Prompt Card. */
export function closeFloatingAiCard(): void {
  activeCardCleanup?.()
  activeCardCleanup = null
}

/**
 * Opens the floating contextual AI Prompt Card beside and below `anchor`
 * (or below the selected canvas element / canvas top-center when invoked via shortcut).
 */
export async function openFloatingAiCard(host: AiAssistantHost, anchor?: FloatingAnchor): Promise<void> {
  closeFloatingAiCard()
  const { ui, editor } = host
  const config = readAiPluginConfig()
  const selected = editor.getSelected()
  const pageName = editor.Pages.getSelected()?.getName() || 'Home'

  // Resolve a sensible anchor if triggered via keyboard shortcut without mouse coords.
  let resolvedAnchor = anchor
  if (!resolvedAnchor && selected) {
    const viewEl = selected.getEl()
    const frameRect = editor.Canvas.getFrameEl()?.getBoundingClientRect()
    if (viewEl && frameRect) {
      const elRect = viewEl.getBoundingClientRect()
      resolvedAnchor = { x: frameRect.left + elRect.left, y: frameRect.top + elRect.bottom }
    }
  }

  const card = element('section', undefined, 'likha-ai-card')
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-label', 'Use AI on this website')

  const header = element('header', undefined, 'likha-ai-card-head')
  const titleWrap = element('div', undefined, 'likha-ai-card-title')
  const title = element('strong', 'Use AI')
  const badge = element('span', 'Checking…', 'likha-ai-badge')
  titleWrap.append(title, badge)

  const closeBtn = element('button', '×', 'likha-ai-close')
  closeBtn.type = 'button'
  closeBtn.setAttribute('aria-label', 'Close AI prompt')
  header.append(titleWrap, closeBtn)

  const statusLine = element('p', 'Checking Chrome Built-in AI (Gemini Nano) availability…', 'likha-ai-status')

  const progressWrap = element('div', undefined, 'likha-ai-progress')
  progressWrap.hidden = true
  const progressBar = document.createElement('progress')
  progressBar.max = 100
  progressBar.value = 0
  const progressText = element('small', 'Downloading Gemini Nano model… 0%')
  progressWrap.append(progressBar, progressText)

  const promptArea = element('textarea', undefined, 'likha-ai-input')
  promptArea.rows = 3
  promptArea.maxLength = 2000
  promptArea.placeholder = selected && selected.get('type') !== 'wrapper'
    ? `Describe how to update this <${selected.get('tagName') || 'element'}>… (Enter to apply)`
    : 'Describe a section to generate… (Enter to apply)'

  const footer = element('div', undefined, 'likha-ai-card-foot')
  const modeSelect = element('select', undefined, 'likha-ai-mode')
  if (selected && selected.get('type') !== 'wrapper') {
    const optReplace = element('option', `Replace <${selected.get('tagName') || 'element'}>`)
    optReplace.value = 'replace'
    modeSelect.append(optReplace)
  }
  const optInsert = element('option', 'Insert section')
  optInsert.value = 'insert'
  modeSelect.append(optInsert)

  const settingsLink = element('a', 'AI settings ↗', 'likha-ai-link')
  settingsLink.href = '/plugins'

  const runBtn = element('button', 'Generate', 'likha-ai-submit')
  runBtn.type = 'button'

  footer.append(modeSelect, settingsLink, runBtn)
  card.append(header, statusLine, progressWrap, promptArea, footer)
  document.body.append(card)

  const pos = computeFloatingCardPosition(
    resolvedAnchor,
    card.offsetWidth || 376,
    card.offsetHeight || 220,
    window.innerWidth,
    window.innerHeight,
  )
  card.style.left = `${pos.left}px`
  card.style.top = `${pos.top}px`

  const onWindowPointerDown = (ev: Event) => {
    if (!card.contains(ev.target as Node)) closeFloatingAiCard()
  }
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.preventDefault()
      closeFloatingAiCard()
    }
  }
  const cleanup = () => {
    window.removeEventListener('pointerdown', onWindowPointerDown, true)
    window.removeEventListener('keydown', onKeyDown)
    card.remove()
  }
  activeCardCleanup = cleanup
  closeBtn.onclick = closeFloatingAiCard
  // Defer pointerdown registration one tick so the triggering click doesn't immediately dismiss the card.
  setTimeout(() => {
    if (activeCardCleanup === cleanup) window.addEventListener('pointerdown', onWindowPointerDown, true)
  }, 0)
  window.addEventListener('keydown', onKeyDown)

  // Check Chrome Gemini Nano availability and apply graceful degradation if unsupported.
  const nano = await detectChromeNano()
  // Abort cleanly if the user already dismissed or replaced this floating card while checking.
  if (activeCardCleanup !== cleanup) return
  const resolved = resolveEffectiveAiProvider(config, nano)
  statusLine.textContent = resolved.reason

  if (!resolved.canRun) {
    badge.textContent = 'Unavailable'
    badge.classList.add('is-muted')
    runBtn.disabled = true
    promptArea.disabled = true
    settingsLink.textContent = 'Link Ollama or API key ↗'
  } else if (resolved.provider === 'chrome-nano') {
    badge.textContent = nano.availability === 'downloadable' ? 'Gemini Nano · Download' : 'Gemini Nano · $0'
    if (resolved.downloading) {
      progressWrap.hidden = false
      progressText.textContent = 'Chrome is downloading Gemini Nano…'
    }
  } else if (resolved.usedFallback) {
    badge.textContent = `Fallback · ${resolved.provider}`
  } else {
    badge.textContent = resolved.provider
  }

  const executePrompt = async () => {
    const instruction = promptArea.value.trim()
    if (!instruction || runBtn.disabled) return
    runBtn.disabled = true
    promptArea.disabled = true
    statusLine.textContent = resolved.provider === 'chrome-nano'
      ? 'Running Chrome Built-in AI (Gemini Nano) locally…'
      : `Prompting ${resolved.provider}${resolved.usedFallback ? ' (linked fallback)' : ''}…`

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
        {
          onDownloadProgress: pct => {
            progressWrap.hidden = false
            progressBar.value = pct
            progressText.textContent = pct < 100
              ? `Downloading local Gemini Nano model… ${pct}%`
              : 'Model downloaded — generating update…'
          },
        },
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
      if (result.css) editor.Css.addRules(result.css)

      host.onChanged()
      closeFloatingAiCard()
      ui.notify(`${result.summary}${result.usedFallback ? ` (via ${result.provider} fallback)` : ''} · Ctrl+Z to undo`)
    } catch (error) {
      statusLine.textContent = error instanceof Error ? error.message : 'AI edit failed.'
      ui.report(error)
      runBtn.disabled = false
      promptArea.disabled = false
      promptArea.focus()
    }
  }

  runBtn.onclick = () => { void executePrompt() }
  promptArea.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault()
      void executePrompt()
    }
  })

  if (!promptArea.disabled) promptArea.focus()
}
