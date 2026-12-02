/**
 * @fileoverview Opaque-origin sandboxed website preview controller.
 *
 * Manages `#preview-dialog`, per-session random `previewToken`, strict preview
 * CSP injection (`vibe-preview.js` + optional `likha-motion.js`), and verified
 * `postMessage` navigation between internal project pages.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor } from 'grapesjs'
import { htmlUsesInteractiveRuntime } from '../interactions'
import { resolvePageFilename } from '../page-settings'
import { renderPage } from '../site-export'
import { $ } from '../shared/dom'
import type { DialogUi } from './dialog-helpers'

export interface PreviewControllerDeps {
  ui: DialogUi
  getEditor: () => Editor
  getProjectName: () => string
  validateBeforePreview: () => void
}

export interface PreviewController {
  open: () => void
  dispose: () => void
}

/**
 * Binds `#preview`, `#preview-close`, `#preview-dialog`, and the `message`
 * navigation bridge so preview rendering remains isolated from `index.ts`.
 */
export function createPreviewController(deps: PreviewControllerDeps): PreviewController {
  const preview = $<HTMLDialogElement>('preview-dialog')
  let previewToken: string | undefined

  const renderPreview = (index: number): void => {
    const editor = deps.getEditor()
    const frame = preview.querySelector('iframe')!
    const paths = editor.Pages.getAll().map((page, at) => resolvePageFilename(page, at))
    const html = renderPage(editor, index, deps.getProjectName())
    const needsMotion = htmlUsesInteractiveRuntime(html)
    const scriptSrc = needsMotion
      ? `${location.origin}/vibe-preview.js ${location.origin}/likha-motion.js`
      : `${location.origin}/vibe-preview.js`
    const csp = `default-src 'none'; script-src ${scriptSrc}; style-src 'unsafe-inline'; img-src data: https:; media-src https:; font-src https:; form-action 'none'; base-uri 'none'`
    const navigation = `<script src="${location.origin}/vibe-preview.js" data-token="${previewToken}" data-pages="${encodeURIComponent(JSON.stringify(paths))}" data-page="${paths[index]}"></script>${needsMotion ? `<script defer src="${location.origin}/likha-motion.js"></script>` : ''}`
    frame.srcdoc = html
      .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`)
      .replace('</body>', `${navigation}</body>`)
  }

  const open = (): void => {
    deps.validateBeforePreview()
    const editor = deps.getEditor()
    previewToken = crypto.randomUUID()
    renderPreview(editor.Pages.getAll().indexOf(editor.Pages.getSelected()!))
    preview.showModal()
  }

  const onClose = (): void => {
    previewToken = undefined
    preview.querySelector('iframe')!.srcdoc = ''
  }

  const onMessage = (event: MessageEvent): void => {
    const frame = preview.querySelector('iframe')!
    if (
      !preview.open
      || event.source !== frame.contentWindow
      || event.origin !== 'null'
      || !previewToken
      || event.data?.token !== previewToken
      || event.data?.type !== 'vibe:preview:navigate'
    ) {
      return
    }
    const editor = deps.getEditor()
    const index = editor.Pages.getAll().findIndex((page, at) => resolvePageFilename(page, at) === event.data.path)
    if (index >= 0) renderPreview(index)
    else deps.ui.notify('External destinations open from your exported website. Preview stays inside this project.')
  }

  deps.ui.action($('preview'), open)
  deps.ui.action($('preview-close'), () => preview.close())
  preview.addEventListener('close', onClose)
  window.addEventListener('message', onMessage)

  return {
    open,
    dispose: () => {
      preview.removeEventListener('close', onClose)
      window.removeEventListener('message', onMessage)
    },
  }
}
