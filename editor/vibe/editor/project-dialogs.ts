/**
 * @fileoverview Project switcher, recovery version history, and website options
 * dialogs extracted from `editor/vibe/index.ts`.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { ProjectData } from 'grapesjs'
import type { ProjectRecord, ProjectRepository } from '../project-store'
import { validateProject } from '../project-format'
import { $, element } from '../shared/dom'
import { setTheme } from '../ui/theme'
import { readMotionPreference, setMotionPreference } from '../ui/motion'
import type { DialogUi } from './dialog-helpers'

export interface ProjectDialogsDeps {
  ui: DialogUi
  getStore: () => ProjectRepository
  getCurrent: () => ProjectRecord
  save: () => Promise<void>
  openProject: (project: ProjectRecord) => Promise<void>
  createProject: (name: string, template: boolean, data?: ProjectData) => Promise<void>
  exportProject: () => void
  replayTour: () => void
}

export interface ProjectDialogs {
  showProjects: () => Promise<void>
  historyDialog: () => Promise<void>
  openWebsiteOptions: () => void
}

/**
 * Creates modal dialog controllers for switching/deleting projects, browsing
 * recovery history snapshots, and opening global website options (`#more`).
 */
export function createProjectDialogs(deps: ProjectDialogsDeps): ProjectDialogs {
  const { ui } = deps

  const showProjects = async (): Promise<void> => {
    const store = deps.getStore()
    await deps.save()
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
          ui.button('Studio template', () => ui.askName('Name your website', 'My studio', name => deps.createProject(name, true)), true),
          ui.button('Blank website', () => ui.askName('Name your website', 'Untitled website', name => deps.createProject(name, false))),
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
          await deps.openProject(latest)
        }),
        ui.button('Duplicate', async () => {
          const latest = await store.get(record.id)
          if (!latest) throw new Error('This site was removed.')
          await deps.createProject(`${latest.name.slice(0, 110)} copy`, false, latest.data)
        }),
        ui.button('Delete', () => ui.confirmAction(
          'Delete website?',
          `Permanently delete “${record.name}” and its local recovery history? Export a project backup first.`,
          async () => {
            await store.remove(record.id, record.revision)
            if (record.id === deps.getCurrent().id) {
              const remaining = await store.list()
              if (remaining.length) {
                const next = await store.get(remaining[0].id)
                if (next) await deps.openProject(next)
              } else {
                await deps.createProject('Untitled website', false)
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

  const historyDialog = async (): Promise<void> => {
    const store = deps.getStore()
    const current = deps.getCurrent()
    await deps.save()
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
        const restored = await store.save({ ...deps.getCurrent(), name: version.name, data: version.data }, deps.getCurrent().revision)
        await deps.openProject(restored)
      }),
    )))
  }

  const openWebsiteOptions = (): void => {
    const store = deps.getStore()
    const body = ui.openDialog('Website options')
    const actions = element('div', undefined, 'dialog-actions')
    actions.append(
      ui.button('Export editable project', deps.exportProject),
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
      ui.button('Replay guided tour', () => { ui.closeDialog(); deps.replayTour() }),
      ui.button('Keyboard shortcuts', () => {
        const content = ui.openDialog('Keyboard shortcuts')
        content.append(element('p', 'Ctrl / Cmd + K: search pages, tools and settings. Ctrl / Cmd + S: save. Ctrl / Cmd + Z: undo. Ctrl / Cmd + Shift + Z or Y: redo. Ctrl / Cmd + C, X, V: copy, cut and paste elements. Ctrl / Cmd + D: duplicate. Delete / Backspace: remove selection. Right-click canvas: element context menu. Escape: select parent or close dialog. Double-click text: edit inline. Arrow keys on panel dividers: resize panels.'))
      }),
    )
    body.append(actions, element('p', `Likha Web — part of the Likha online presence suite (getlikha.com). Based on Silex by lexoyo and Silex Labs. Free software under AGPLv3. ${store.kind === 'cloud' ? 'You are using a private cloud workspace.' : 'You are using browser-local storage.'}`))
    const source = element('a', 'Upstream source and credits')
    source.href = 'https://github.com/silexlabs/Silex'
    source.target = '_blank'
    source.rel = 'noopener noreferrer'
    body.append(source)
  }

  return { showProjects, historyDialog, openWebsiteOptions }
}
