/**
 * @fileoverview Registers all `Ctrl/Cmd+K` command palette actions for the
 * visual editor and forwards shortcuts from inside the GrapesJS canvas iframe.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { Editor, Property, Sector } from 'grapesjs'
import { Command, createCommandPalette } from '../ui/command-palette'
import type { EditorMode } from '../ui/simple-mode'
import { $ } from '../shared/dom'
import type { EditorDialogs } from './dialogs'

export interface EditorPaletteOptions {
  editor: Editor
  dialogs: EditorDialogs
  save: () => Promise<void>
  exportProject: () => void
  historyDialog: () => Promise<void>
  showTab: (tab: string) => void
  togglePanel: (side: 'left' | 'right', open?: boolean) => void
  applyEditorMode: (next: EditorMode, options?: { announce?: boolean; persist?: boolean }) => void
  fitCanvas: () => void
  updateSelection: () => void
  closeMobilePanels: () => void
  replayTour: () => void
  onError: (error: unknown) => void
}

/**
 * Attaches the editor's command palette to `#command-search`, global keyboard
 * events, and the active GrapesJS canvas iframe document.
 */
export function bindEditorPalette(opts: EditorPaletteOptions): void {
  const { editor, dialogs } = opts
  const palette = createCommandPalette(() => {
    const commands: Command[] = [
      { id: 'dashboard', label: 'Open site dashboard', section: 'Workspace', keywords: 'home projects websites templates', run: async () => { await opts.save(); location.assign('/dashboard') } },
      { id: 'save', label: 'Save site', section: 'Actions', keywords: 'backup changes', run: opts.save },
      { id: 'preview', label: 'Preview website', section: 'Actions', run: () => $('preview').click() },
      { id: 'export-site', label: 'Export website ZIP', section: 'Actions', keywords: 'publish upload hosting download', run: () => $('export').click() },
      { id: 'export-project', label: 'Download editable project', section: 'Actions', keywords: 'backup json', run: opts.exportProject },
      { id: 'import', label: 'Import project', section: 'Actions', run: () => $<HTMLInputElement>('import-file').click() },
      { id: 'history', label: 'Version history', section: 'Actions', keywords: 'restore recovery revisions', run: opts.historyDialog },
      { id: 'undo', label: 'Undo', section: 'Actions', disabled: () => !editor.UndoManager.hasUndo(), run: () => editor.UndoManager.undo() },
      { id: 'redo', label: 'Redo', section: 'Actions', disabled: () => !editor.UndoManager.hasRedo(), run: () => editor.UndoManager.redo() },
      { id: 'breakpoints', label: 'Manage custom breakpoints', section: 'Responsive', keywords: 'device screen media query width', run: dialogs.manageBreakpoints },
      { id: 'custom-css', label: 'Edit site custom CSS', section: 'Style', keywords: 'stylesheet rules variables tokens', run: dialogs.editCustomCss },
      { id: 'insert-embed', label: 'Embed map, form, booking, or video', section: 'Actions', keywords: 'google maps forms calendly cal youtube vimeo bawkbox iframe widget', run: dialogs.insertEmbed },
      { id: 'insert-html', label: 'Insert custom HTML', section: 'Actions', keywords: 'code snippet embed widget markup', run: dialogs.insertCustomHtml },
      { id: 'css-plugins', label: 'Manage CSS plugins', section: 'Style', keywords: 'extensions stylesheets glassmorphism brutalist import', run: dialogs.manageCssPlugins },
      { id: 'add-page', label: 'Add a page', section: 'Pages', run: () => { opts.showTab('pages'); $('add-page').click() } },
      { id: 'header', label: 'Edit shared header', section: 'Site', run: () => { opts.showTab('site'); $('edit-header').click() } },
      { id: 'footer', label: 'Edit shared footer', section: 'Site', run: () => { opts.showTab('site'); $('edit-footer').click() } },
      { id: 'style-body', label: 'Style the page body', section: 'Style', run: () => { editor.select(editor.getWrapper()); opts.togglePanel('right', true); $('style-tab').click() } },
      { id: 'settings', label: 'Element settings', section: 'Inspector', keywords: 'attributes id title alt text', run: () => { opts.togglePanel('right', true); $('settings-tab').click() } },
      { id: 'mode-simple', label: 'Switch to Simple mode (Visual Studio)', section: 'Workspace', keywords: 'simple easy beginner studio visual', run: () => opts.applyEditorMode('simple', { announce: true }) },
      { id: 'mode-guided', label: 'Switch to Guided mode', section: 'Workspace', keywords: 'guided inspector standard layout', run: () => opts.applyEditorMode('guided', { announce: true }) },
      { id: 'mode-advanced', label: 'Switch to Advanced mode', section: 'Workspace', keywords: 'css full pro expert', run: () => opts.applyEditorMode('advanced', { announce: true }) },
      { id: 'replay-tour', label: 'Replay guided editor tour', section: 'Workspace', keywords: 'tutorial onboarding walkthrough help', run: opts.replayTour },
      { id: 'options', label: 'Project options and appearance', section: 'Workspace', keywords: 'light dark theme keyboard shortcuts', run: () => $('more').click() },
    ]

    for (const [tab, label] of [
      ['blocks', 'Add elements'],
      ['layers', 'Navigator and layers'],
      ['pages', 'Pages'],
      ['components', 'Reusable components'],
      ['cms', 'Content collections'],
      ['assets', 'Images and assets'],
      ['site', 'Shared site layout'],
    ]) {
      commands.push({ id: `panel-${tab}`, label, section: 'Tools', keywords: tab, run: () => opts.showTab(tab) })
    }

    for (const page of editor.Pages.getAll()) {
      commands.push({
        id: `page-${page.getId()}`,
        label: page.getName() || String(page.getId()),
        section: 'Open page',
        keywords: 'navigate',
        run: () => {
          editor.Pages.select(page)
          opts.fitCanvas()
          opts.updateSelection()
          opts.closeMobilePanels()
        },
      })
    }

    for (const device of editor.Devices.getAll()) {
      commands.push({
        id: `device-${device.id}`,
        label: `${device.getName()} viewport`,
        section: 'Responsive',
        keywords: 'breakpoint screen size',
        run: () => {
          editor.Devices.select(device)
          $<HTMLSelectElement>('device').value = String(device.id)
        },
      })
    }

    editor.StyleManager.getSectors().forEach((sector: Sector) => {
      sector.getProperties().forEach((property: Property) => {
        commands.push({
          id: `style-${sector.getId()}-${property.getId()}`,
          label: property.getName(),
          section: `Style · ${sector.getName()}`,
          keywords: property.getId(),
          disabled: () => !editor.getSelected(),
          run: () => {
            if (['position', 'extra'].includes(sector.getId())) opts.applyEditorMode('advanced', { announce: false })
            opts.togglePanel('right', true)
            $('style-tab').click()
            const search = $<HTMLInputElement>('style-search')
            search.value = property.getId()
            search.dispatchEvent(new Event('input'))
            search.focus()
          },
        })
      })
    })

    return commands
  }, opts.onError)

  $('command-search').addEventListener('click', palette.open)

  // Forward Ctrl/Cmd+K when keyboard focus is inside the GrapesJS canvas iframe.
  let frameDocument: Document | undefined
  const listen = () => {
    const doc = editor.Canvas.getDocument()
    if (!doc || frameDocument === doc) return
    frameDocument?.removeEventListener('keydown', palette.shortcut, true)
    doc.addEventListener('keydown', palette.shortcut, true)
    frameDocument = doc
  }
  const pageChanged = () => requestAnimationFrame(listen)
  editor.on('canvas:frame:load:body', listen)
  editor.on('page:select', pageChanged)
  editor.on('destroy', () => {
    palette.dispose()
    frameDocument?.removeEventListener('keydown', palette.shortcut, true)
    editor.off('canvas:frame:load:body', listen)
    editor.off('page:select', pageChanged)
  })
}
